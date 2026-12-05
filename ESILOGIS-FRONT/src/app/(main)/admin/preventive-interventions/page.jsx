"use client";
import Link from "next/link";
import Side from "@/app/components/sidebar/Sidebar";
import Nav from "@/app/components/NavBar/Nav";
import InterventionsTablePhone from "@/app/components/intervention-table-phone/intervention-table-phone";
import InterventionTable from "@/app/components/intervention-table/interventionTable";
import arrows from "../../../../../public/Images/arrows.svg";
import Image from "next/image";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle, AlertCircle, AlertTriangle, Loader } from "lucide-react";
import useSWR from "swr";
import useSWRMutation from "swr/mutation";
import { api, unwrapList } from "@/lib/api";

export default function InterventionsPage() {
    const router = useRouter();
    const [isMobile, setIsMobile] = useState(false);
    const [interventions, setInterventions] = useState([]);
    const [loading, setLoading] = useState(true);

    // /api/intervention/planned is paginated, so paging/search/priority are
    // sent to the API instead of downloading and filtering every row here.
    const [query, setQuery] = useState({
        page: 1,
        limit: 20,
        search: "",
        priority: "All",
    });
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
    });
    const [toast, setToast] = useState({
        visible: false,
        message: "",
        type: "",
    });

    // Toast notification helper
    const showToast = (message, type = "success") => {
        setToast({ visible: true, message, type });
        setTimeout(
            () => setToast({ visible: false, message: "", type: "" }),
            3000
        );
    };

    // Format priority from API format ("HIGH") to display format ("High")
    const formatPriority = (priority) => {
        if (!priority) return "Medium";
        
        // Convert to title case (first letter uppercase, rest lowercase)
        return priority.charAt(0).toUpperCase() + priority.slice(1).toLowerCase();
    };

    // Format date from ISO to readable format
    const formatDateTime = (dateString) => {
        if (!dateString) return "";
        
        const date = new Date(dateString);
        const options = { weekday: 'long', hour: '2-digit', minute: '2-digit' };
        return date.toLocaleDateString('en-US', options).replace(',', ', ');
    };

    // Fetch interventions from API
    const fetchInterventions = async () => {
        try {
            setLoading(true);
            
            const params = new URLSearchParams({
                page: String(query.page),
                limit: String(query.limit),
                sort: "createdAt",
                dir: "desc",
            });
            if (query.search.trim()) params.set("search", query.search.trim());
            if (query.priority !== "All") {
                params.set("priority", query.priority.toUpperCase());
            }

            const response = await fetch(
                `http://localhost:3001/api/intervention/planned?${params.toString()}`,
                {
                    method: "GET",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${sessionStorage.getItem("token")}`,
                    },
                }
            );

            if (!response.ok) {
                if (response.status === 401) {
                    showToast('Session expired. Please login again.', 'error');
                    setTimeout(() => router.push('/login'), 2000);
                    return;
                }
                throw new Error(`Failed to fetch interventions: ${response.status}`);
            }

            const result = await response.json();
            console.log("Raw interventions data:", result);

            if (result.success && Array.isArray(result.data)) {
                // Transform API data to match component's expected format
                const transformedData = result.data.map(intervention => ({
                    id: intervention.id,
                    dateTime: formatDateTime(intervention.createdAt),
                    location: intervention.location?.name || "Unknown",
                    description: intervention.description || "",
                    status: intervention.status || "PENDING",
                    priority: formatPriority(intervention.priority),
                    plannedAt: intervention.plannedAt,
                    type: intervention.type,
                    equipmentId: intervention.equipmentId,
                    equipmentName: intervention.equipment?.inventoryCode || "Unknown equipment",
                    // Transform assignees
                    assignees: Array.isArray(intervention.assignees) ? 
                        intervention.assignees.map(assignee => ({
                            id: assignee.personId,
                            name: `${assignee.person?.firstName || ""} ${assignee.person?.lastName || ""}`.trim() || "Unknown",
                            // Use a default avatar if none provided
                            avatar: assignee.person?.avatarUrl || "https://randomuser.me/api/portraits/men/1.jpg"
                        })) : []
                }));
                
                setInterventions(transformedData);
                setPagination(
                    result.pagination ?? {
                        page: query.page,
                        limit: query.limit,
                        total: transformedData.length,
                        totalPages: 1,
                    }
                );
                console.log("Transformed interventions:", transformedData);
            } else {
                console.error("Invalid API response format:", result);
                showToast('Failed to load interventions data', 'error');
            }
        } catch (error) {
            console.error("Error fetching interventions:", error);
            showToast(`Error: ${error.message}`, 'error');
        } finally {
            setLoading(false);
        }
    };

    // Fetch technicians from API. This is a static list: SWR caches it for
    // five minutes and dedupes concurrent mounts, so navigating back to this
    // page does not refetch it.
    const [technicians, setTechnicians] = useState([]);
    const { data: techniciansData } = useSWR("/api/technicians");

    // Bulk writes. SWR mutations give these actions a single, deduped trigger
    // and reuse the shared api client (auth header + normalized errors).
    const { trigger: triggerBulkUpdate } = useSWRMutation(
        "/api/intervention/bulk-update",
        (_key, { arg: { ids, payload } }) =>
            Promise.all(
                ids.map((id) =>
                    api.put(`/api/intervention/${id}`, payload).then(() => id)
                )
            )
    );

    const { trigger: triggerBulkDelete } = useSWRMutation(
        "/api/intervention/bulk-delete",
        (_key, { arg: { ids } }) =>
            Promise.all(
                ids.map((id) =>
                    api.delete(`/api/intervention/${id}`).then(() => id)
                )
            )
    );

    const { trigger: triggerAssignWorkers } = useSWRMutation(
        "/api/intervention/assign-multiple",
        (_key, { arg }) => api.post("/api/intervention/assign-multiple", arg)
    );

    useEffect(() => {
        const list = unwrapList(techniciansData);
        if (!list.length) return;

        setTechnicians(
            list.map(tech => ({
                id: tech.id,
                name: `${tech.firstName || ""} ${tech.lastName || ""}`.trim() || tech.email,
                avatar: tech.avatarUrl || "https://randomuser.me/api/portraits/men/1.jpg",
            }))
        );
    }, [techniciansData]);

    // Refetch on mount and whenever paging/search/filters change. Debounced so
    // typing doesn't fire a request per keystroke.
    useEffect(() => {
        const timer = setTimeout(() => {
            fetchInterventions();
        }, 300);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [query]);

    // API integration for handlers
    // Bulk actions run the per-id writes in parallel. Status, priority and
    // cancellation all go through PUT /api/intervention/:id; there are no
    // /status, /priority or /cancel sub-routes on the backend.
    const runBulkUpdate = async (ids, payload, label) => {
        try {
            showToast(`${label}...`, 'info');

            return await triggerBulkUpdate({ ids, payload });
        } catch (error) {
            console.error(`Error during bulk ${label}:`, error);
            showToast(`Failed: ${error.message}`, 'error');
            return null;
        }
    };

    const handleStatusChange = async (ids, status) => {
        const updated = await runBulkUpdate(
            ids,
            { status: status.toUpperCase() },
            'Updating status'
        );
        if (!updated) return false;

        setInterventions(prev =>
            prev.map(intervention =>
                ids.includes(intervention.id)
                    ? { ...intervention, status: status.toUpperCase() }
                    : intervention
            )
        );

        showToast(`Status updated to ${status}`, 'success');
        return true;
    };

    const handlePriorityChange = async (ids, priority) => {
        const updated = await runBulkUpdate(
            ids,
            { priority: priority.toUpperCase() },
            'Updating priority'
        );
        if (!updated) return false;

        setInterventions(prev =>
            prev.map(intervention =>
                ids.includes(intervention.id)
                    ? { ...intervention, priority: formatPriority(priority.toUpperCase()) }
                    : intervention
            )
        );

        showToast(`Priority updated to ${priority}`, 'success');
        return true;
    };

    const handleAssignWorkers = async (interventionIds, technicianIds) => {
        try {
            showToast('Assigning technicians...', 'info');

            // Single batch call; the backend writes every assignment in one
            // transaction instead of one request per intervention.
            await triggerAssignWorkers({ interventionIds, technicianIds });

            // Update local state with the newly assigned technicians
            const assignedTechs = technicians.filter(tech => technicianIds.includes(tech.id));

            setInterventions(prev =>
                prev.map(intervention => {
                    if (interventionIds.includes(intervention.id)) {
                        return {
                            ...intervention,
                            assignees: [
                                ...intervention.assignees.filter(a => !technicianIds.includes(a.id)),
                                ...assignedTechs.map(tech => ({
                                    id: tech.id,
                                    name: tech.name,
                                    avatar: tech.avatar
                                }))
                            ]
                        };
                    }
                    return intervention;
                })
            );

            showToast('Technicians assigned successfully', 'success');
            return true;
        } catch (error) {
            console.error("Error assigning technicians:", error);
            showToast(`Failed to assign technicians: ${error.message}`, 'error');
            return false;
        }
    };

    const handleCancelIntervention = async (ids) => {
        const updated = await runBulkUpdate(ids, { status: "CANCELLED" }, 'Cancelling interventions');
        if (!updated) return false;

        setInterventions(prev =>
            prev.map(intervention =>
                ids.includes(intervention.id)
                    ? { ...intervention, status: "CANCELLED" }
                    : intervention
            )
        );

        showToast('Interventions cancelled successfully', 'success');
        return true;
    };

    const handleDeleteIntervention = async (ids) => {
        try {
            showToast('Deleting interventions...', 'info');

            await triggerBulkDelete({ ids });
            // Remove deleted interventions from local state
            setInterventions(prev => prev.filter(intervention => !ids.includes(intervention.id)));
            
            showToast('Interventions deleted successfully', 'success');
            return true;
        } catch (error) {
            console.error("Error deleting interventions:", error);
            showToast(`Failed to delete interventions: ${error.message}`, 'error');
            return false;
        }
    };

    useEffect(() => {
        // Check if we're on the client side
        if (typeof window !== "undefined") {
            // Set initial state
            setIsMobile(window.innerWidth < 640);

            // Add resize listener
            const handleResize = () => {
                setIsMobile(window.innerWidth < 640);
            };

            window.addEventListener("resize", handleResize);

            // Clean up
            return () => window.removeEventListener("resize", handleResize);
        }
    }, []);

    return (
        <section className="w-full min-h-screen flex flex-row items-start justify-center bg-gray-100 relative overflow-hidden">
            <div className="hidden sm:block absolute top-0 right-0 z-10">
                <Image src={arrows} alt="" width={212} />
            </div>

           
            {/* Toast notification */}
            {toast.visible && (
                <div
                    className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg flex items-center ${
                        toast.type === "success"
                            ? "bg-green-50 text-green-800 border border-green-200"
                            : toast.type === "error"
                            ? "bg-red-50 text-red-800 border border-red-200"
                            : toast.type === "warning"
                            ? "bg-yellow-50 text-yellow-800 border border-yellow-200"
                            : "bg-blue-50 text-blue-800 border border-blue-200"
                    }`}
                >
                    {toast.type === "success" && (
                        <CheckCircle className="h-5 w-5 mr-2" />
                    )}
                    {toast.type === "error" && (
                        <AlertCircle className="h-5 w-5 mr-2" />
                    )}
                    {toast.type === "warning" && (
                        <AlertTriangle className="h-5 w-5 mr-2" />
                    )}
                    {toast.type === "info" && (
                        <Loader className="h-5 w-5 mr-2 animate-spin" />
                    )}
                    <span>{toast.message}</span>
                </div>
            )}

            <div className={`w-full min-w-0 ${isMobile ? "mt-16" : "ml-[134px]"}`}>
                <div className="">
                    <h1 className=" p-6 font-semibold text-[26.07px]">
                        Preventive Interventions (PI)
                    </h1>
                </div>

                {/* Conditionally render the appropriate table based on screen size */}
                {!isMobile ? (
                    <div className="">
                        <InterventionTable
                            interventions={interventions}
                            technicians={technicians}
                            onStatusChange={handleStatusChange}
                            onPriorityChange={handlePriorityChange}
                            onAssignWorkers={handleAssignWorkers}
                            onCancelIntervention={handleCancelIntervention}
                            onDeleteIntervention={handleDeleteIntervention}
                            addTaskLink="/admin/new-intervention"
                            loadingData={loading}
                            onPageChange={(page) =>
                                setQuery((prev) => ({ ...prev, page }))
                            }
                            search={query.search}
                            setSearch={(value) =>
                                setQuery((prev) => ({ ...prev, search: value, page: 1 }))
                            }
                            filterPriority={query.priority}
                            setFilterPriority={(value) =>
                                setQuery((prev) => ({ ...prev, priority: value, page: 1 }))
                            }
                        />
                    </div>
                ) : (
                    <div>
                        <InterventionsTablePhone
                            interventions={interventions}
                            technicians={technicians}
                            onStatusChange={handleStatusChange}
                            onPriorityChange={handlePriorityChange}
                            onAssignWorkers={handleAssignWorkers}
                            onCancelIntervention={handleCancelIntervention}
                            onDeleteIntervention={handleDeleteIntervention}
                            addTaskLink="/admin/new-intervention"
                            loadingData={loading}
                            onPageChange={(page) =>
                                setQuery((prev) => ({ ...prev, page }))
                            }
                            search={query.search}
                            setSearch={(value) =>
                                setQuery((prev) => ({ ...prev, search: value, page: 1 }))
                            }
                            filterPriority={query.priority}
                            setFilterPriority={(value) =>
                                setQuery((prev) => ({ ...prev, priority: value, page: 1 }))
                            }
                        />
                    </div>
                )}

                {/* Server-side pagination footer (shared by both layouts) */}
                {(pagination.totalPages ?? 0) > 0 && (
                    <div className="mx-4 mt-2 flex items-center justify-between rounded border border-gray-300 bg-gray-100 px-4 py-2 text-xs text-gray-600">
                        <span>
                            Page {pagination.page} of {pagination.totalPages} · {pagination.total} total
                        </span>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                className="rounded border border-gray-300 bg-white px-3 py-1 disabled:opacity-50"
                                disabled={pagination.page <= 1}
                                onClick={() =>
                                    setQuery((prev) => ({ ...prev, page: prev.page - 1 }))
                                }
                            >
                                Previous
                            </button>
                            <button
                                type="button"
                                className="rounded border border-gray-300 bg-white px-3 py-1 disabled:opacity-50"
                                disabled={pagination.page >= pagination.totalPages}
                                onClick={() =>
                                    setQuery((prev) => ({ ...prev, page: prev.page + 1 }))
                                }
                            >
                                Next
                            </button>
                        </div>
                    </div>
                )}

                <div className="flex justify-end px-4 py-3 text-white">
                    <button className="bg-[#474747] px-24 py-1 rounded-xl">
                        Download as pdf
                    </button>
                </div>
            </div>
        </section>
    );
}