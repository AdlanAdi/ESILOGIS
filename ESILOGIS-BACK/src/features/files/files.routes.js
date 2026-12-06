const express = require("express");
const multer = require("multer");
const cloudinary = require("../../config/cloudinary");
const prisma = require("../../lib/prisma");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const axios = require("axios");
const {
    authenticate,
} = require("../../middleware/auth.middleware");
const { uploadLimiter } = require("../../middleware/rate-limit.middleware");
const { Role } = require("@prisma/client");
const logger = require("../../utils/logger");
const { resolveSearchIds } = require("../search/search-query");

const filesRouter = express.Router();

// Create uploads directory if it doesn't exist
const uploadDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// File size limit - 10MB
const FILE_SIZE_LIMIT = 10 * 1024 * 1024;
const MAX_DOWNLOAD_SIZE = 25 * 1024 * 1024;

const ALLOWED_MIME_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

const ALLOWED_EXTENSIONS = new Set([
    ".jpg",
    ".jpeg",
    ".png",
    ".gif",
    ".webp",
    ".pdf",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
]);

// Validate both the declared MIME type and the file extension. The MIME type
// is client supplied, so the extension check narrows what can be stored.
function fileFilter(req, file, cb) {
    const extension = path.extname(path.basename(file.originalname)).toLowerCase();

    if (
        !ALLOWED_MIME_TYPES.has(file.mimetype) ||
        !ALLOWED_EXTENSIONS.has(extension)
    ) {
        return cb(
            new Error(
                "Invalid file type. Only images, PDFs and Office documents are allowed."
            )
        );
    }

    cb(null, true);
}

const storage = multer.diskStorage({
    destination(req, file, cb) {
        cb(null, uploadDir);
    },
    filename(req, file, cb) {
        const extension = path.extname(path.basename(file.originalname)).toLowerCase();
        cb(null, `${Date.now()}-${crypto.randomUUID()}${extension}`);
    },
});

const upload = multer({
    storage,
    limits: {
        fileSize: FILE_SIZE_LIMIT,
        files: 1,
        fields: 10,
        parts: 12,
    },
    fileFilter,
}).single("file");

// Remove any temporary file multer wrote for this request.
function cleanupUploadedFiles(req) {
    const files = req.file ? [req.file] : [];

    files.forEach((file) => {
        if (file?.path && fs.existsSync(file.path)) {
            try {
                fs.unlinkSync(file.path);
            } catch (error) {
                logger.warn(`Failed to remove temporary upload: ${error.message}`);
            }
        }
    });
}

function isCloudinaryUrl(fileUrl) {
    try {
        const url = new URL(fileUrl);
        return (
            (url.protocol === "https:" || url.protocol === "http:") &&
            url.hostname.endsWith("cloudinary.com")
        );
    } catch {
        return false;
    }
}

// Cloudinary URLs look like /<type>/upload/v123/folder/name.ext. Raw assets
// keep their extension in the public id; image/video assets drop it.
function parseCloudinaryAsset(fileUrl) {
    try {
        const { pathname } = new URL(fileUrl);
        const segments = pathname.split("/").filter(Boolean);
        const uploadIndex = segments.indexOf("upload");

        if (uploadIndex < 1) return null;

        const resourceType = segments[uploadIndex - 1];
        let idSegments = segments.slice(uploadIndex + 1);

        if (/^v\d+$/.test(idSegments[0] || "")) {
            idSegments = idSegments.slice(1);
        }

        const publicIdWithExtension = idSegments.join("/");
        const publicId =
            resourceType === "raw"
                ? publicIdWithExtension
                : publicIdWithExtension.replace(/\.[^/.]+$/, "");

        return { resourceType, publicId };
    } catch {
        return null;
    }
}

// Build a header value that is safe for non-ASCII names and cannot inject
// extra headers through quotes or newlines.
function contentDisposition(originalName) {
    const name = path.basename(originalName || "download");
    const fallback = name
        .replace(/[^\x20-\x7e]/g, "_")
        .replace(/["\\\r\n]/g, "_");
    return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(
        name
    )}`;
}

function parseId(value) {
    const id = Number.parseInt(value, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

// File upload endpoint
filesRouter.post("/", uploadLimiter, authenticate, (req, res) => {
    upload(req, res, async function (err) {
        try {
            if (err) {
                const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
                const message =
                    err.code === "LIMIT_FILE_SIZE"
                        ? "File is too large. Maximum size is 10 MB."
                        : err.message;

                logger.warn(`Upload rejected: ${message}`);
                return res.status(status).json({
                    success: false,
                    message,
                });
            }

            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: "No file uploaded",
                });
            }

            const file = req.file;
            const result = await cloudinary.uploader.upload(file.path, {
                resource_type: "auto",
                folder: "esilogis",
            });

            const { interventionId, equipmentId } = req.body;
            const userId = req.user.id;

            const document = await prisma.document.create({
                data: {
                    filename: file.originalname,
                    originalName: file.originalname,
                    path: result.secure_url,
                    mimetype: file.mimetype,
                    size: file.size,
                    uploadedById: userId,
                    ...(interventionId && {
                        interventionId: parseInt(interventionId, 10),
                    }),
                    ...(equipmentId && {
                        equipmentId: parseInt(equipmentId, 10),
                    }),
                },
            });

            logger.info(`File uploaded: ${document.id}`);
            return res.status(201).json({
                success: true,
                message: "File uploaded successfully",
                data: document,
            });
        } catch (error) {
            logger.error(`Error uploading file: ${error.message}`);
            return res.status(500).json({
                success: false,
                message: "Failed to upload file",
            });
        } finally {
            // The DB stores the Cloudinary URL, not the temporary disk file.
            cleanupUploadedFiles(req);
        }
    });
});

// Get documents by intervention ID
filesRouter.get("/intervention/:id", authenticate, async (req, res) => {
    try {
        const interventionId = parseId(req.params.id);
        if (!interventionId) {
            return res.status(400).json({
                success: false,
                message: "Invalid intervention id",
            });
        }

        const documents = await prisma.document.findMany({
            where: { interventionId },
            include: {
                uploadedBy: {
                    select: {
                        email: true,
                        firstName: true,
                        lastName: true,
                    },
                },
            },
            orderBy: { uploadedAt: "desc" },
        });

        res.status(200).json({
            success: true,
            data: documents,
        });
    } catch (error) {
        logger.error(`Error retrieving documents: ${error.message}`);
        res.status(500).json({
            success: false,
            message: "Failed to retrieve documents",
        });
    }
});

// Get documents by equipment ID
filesRouter.get("/equipment/:id", authenticate, async (req, res) => {
    try {
        const equipmentId = parseId(req.params.id);
        if (!equipmentId) {
            return res.status(400).json({
                success: false,
                message: "Invalid equipment id",
            });
        }

        const documents = await prisma.document.findMany({
            where: { equipmentId },
            include: {
                uploadedBy: {
                    select: {
                        email: true,
                        firstName: true,
                        lastName: true,
                    },
                },
            },
            orderBy: { uploadedAt: "desc" },
        });

        res.status(200).json({
            success: true,
            data: documents,
        });
    } catch (error) {
        logger.error(`Error retrieving documents: ${error.message}`);
        res.status(500).json({
            success: false,
            message: "Failed to retrieve documents",
        });
    }
});

// Get text documents only (PDFs, Word docs, etc.)
filesRouter.get("/documents", authenticate, async (req, res) => {
    try {
        const documentMimeTypes = [
            "application/pdf",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.ms-excel",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "text/plain",
            "text/csv",
        ];

        const where = {
            mimetype: { in: documentMimeTypes },
        };

        const term =
            typeof req.query.search === "string" ? req.query.search.trim() : "";
        if (term) {
            const matchingIds = await resolveSearchIds("document", term, {
                limit: 2000,
            });
            if (matchingIds !== null) where.id = { in: matchingIds };
        }

        const documents = await prisma.document.findMany({
            where,
            include: {
                uploadedBy: {
                    select: {
                        email: true,
                        firstName: true,
                        lastName: true,
                    },
                },
            },
            orderBy: { uploadedAt: "desc" },
        });

        res.status(200).json({
            success: true,
            data: documents,
        });
    } catch (error) {
        logger.error(`Error retrieving document files: ${error.message}`);
        res.status(500).json({
            success: false,
            message: "Failed to retrieve document files",
        });
    }
});

// Delete document. Admins may delete any document; other users only their own.
filesRouter.delete("/:id", authenticate, async (req, res) => {
    try {
        const documentId = parseId(req.params.id);
        if (!documentId) {
            return res.status(400).json({
                success: false,
                message: "Invalid document id",
            });
        }

        const document = await prisma.document.findUnique({
            where: { id: documentId },
        });

        if (!document) {
            return res.status(404).json({
                success: false,
                message: "Document not found",
            });
        }

        const isOwner = document.uploadedById === req.user.id;
        if (req.user.role !== Role.ADMIN && !isOwner) {
            logger.warn(
                `User ${req.user.email} tried to delete document ${document.id}`
            );
            return res.status(403).json({
                success: false,
                message: "You do not have permission to delete this document",
            });
        }

        let cloudinaryDeleted = false;
        if (isCloudinaryUrl(document.path)) {
            const asset = parseCloudinaryAsset(document.path);
            if (asset) {
                try {
                    const result = await cloudinary.uploader.destroy(asset.publicId, {
                        resource_type: asset.resourceType,
                    });
                    cloudinaryDeleted =
                        result.result === "ok" || result.result === "not found";
                } catch (error) {
                    // Keep the DB delete usable if storage is unreachable; the
                    // orphaned asset can be cleaned up separately.
                    logger.warn(
                        `Failed to delete Cloudinary asset ${asset.publicId}: ${error.message}`
                    );
                }
            }
        }

        await prisma.document.delete({
            where: { id: documentId },
        });

        res.status(200).json({
            success: true,
            message: "Document deleted successfully",
            cloudinaryDeleted,
        });
    } catch (error) {
        logger.error(`Error deleting document: ${error.message}`);
        res.status(500).json({
            success: false,
            message: "Failed to delete document",
        });
    }
});

// Download a document by streaming it through the API.
filesRouter.get("/:id/download", authenticate, async (req, res) => {
    try {
        const documentId = parseId(req.params.id);
        if (!documentId) {
            return res.status(400).json({
                success: false,
                message: "Invalid document id",
            });
        }

        const document = await prisma.document.findUnique({
            where: { id: documentId },
        });

        if (!document) {
            return res.status(404).json({
                success: false,
                message: "Document not found",
            });
        }

        if (!isCloudinaryUrl(document.path)) {
            return res.status(400).json({
                success: false,
                message: "Unsupported document location",
            });
        }

        logger.info(`Starting download of file: ${document.id}`);

        const response = await axios({
            method: "GET",
            url: document.path,
            responseType: "stream",
            timeout: 30000,
            maxContentLength: MAX_DOWNLOAD_SIZE,
            maxBodyLength: MAX_DOWNLOAD_SIZE,
        });

        res.setHeader(
            "Content-Disposition",
            contentDisposition(document.originalName)
        );
        res.setHeader("Content-Type", document.mimetype);

        response.data.pipe(res);

        response.data.on("end", () => {
            logger.info(`File downloaded successfully: ${document.id}`);
        });

        response.data.on("error", (error) => {
            logger.error(`Error streaming file: ${error.message}`);
            if (!res.headersSent) {
                res.status(502).json({
                    success: false,
                    message: "Failed to download document",
                });
            } else {
                res.destroy();
            }
        });
    } catch (error) {
        logger.error(`Error downloading document: ${error.message}`);
        if (!res.headersSent) {
            res.status(502).json({
                success: false,
                message: "Failed to download document",
            });
        }
    }
});

module.exports = filesRouter;
