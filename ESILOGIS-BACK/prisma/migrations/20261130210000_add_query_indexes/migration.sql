-- DropIndex
DROP INDEX "intervention_priority_idx";

-- DropIndex
DROP INDEX "intervention_reported_by_user_id_idx";

-- DropIndex
DROP INDEX "intervention_status_idx";

-- CreateIndex
CREATE INDEX "document_intervention_id_uploaded_at_idx" ON "document"("intervention_id", "uploaded_at");

-- CreateIndex
CREATE INDEX "document_equipment_id_uploaded_at_idx" ON "document"("equipment_id", "uploaded_at");

-- CreateIndex
CREATE INDEX "equipment_type_id_idx" ON "equipment"("type_id");

-- CreateIndex
CREATE INDEX "equipment_location_id_idx" ON "equipment"("location_id");

-- CreateIndex
CREATE INDEX "intervention_type_created_at_idx" ON "intervention"("type", "created_at");

-- CreateIndex
CREATE INDEX "intervention_type_status_idx" ON "intervention"("type", "status");

-- CreateIndex
CREATE INDEX "intervention_reported_by_user_id_created_at_idx" ON "intervention"("reported_by_user_id", "created_at");

-- CreateIndex
CREATE INDEX "intervention_status_resolved_at_idx" ON "intervention"("status", "resolved_at");

-- CreateIndex
CREATE INDEX "intervention_priority_created_at_idx" ON "intervention"("priority", "created_at");

-- CreateIndex
CREATE INDEX "intervention_assignment_person_id_idx" ON "intervention_assignment"("person_id");

-- CreateIndex
CREATE INDEX "intervention_history_intervention_id_logged_at_idx" ON "intervention_history"("intervention_id", "logged_at");

-- CreateIndex
CREATE INDEX "notification_userId_createdAt_idx" ON "notification"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "notification_userId_read_idx" ON "notification"("userId", "read");

-- CreateIndex
CREATE INDEX "pause_intervention_id_idx" ON "pause"("intervention_id");

-- CreateIndex
CREATE INDEX "person_is_technician_is_retired_created_at_idx" ON "person"("is_technician", "is_retired", "created_at");
