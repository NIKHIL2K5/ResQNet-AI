# 05 — Database Design (Neon Cloud PostgreSQL + Prisma)

ResQNet AI uses **Neon Cloud PostgreSQL** exclusively (`DATABASE_URL` pooled for runtime queries, `DIRECT_URL` direct for Prisma migrations). All 24 domain models use UUID primary keys, UTC `Timestamptz(6)` timestamps, foreign-key relations, indexes, and unique idempotency keys.

```mermaid
erDiagram
  Role ||--o{ User : assigns
  Incident ||--o{ AffectedZone : contains
  Incident ||--o{ Assessment : has
  Incident ||--o{ WeatherObservation : tracks
  Incident ||--o{ AgentWorkflow : triggers
  AgentWorkflow ||--o{ AgentExecution : records
  Incident ||--o{ ReliefPlan : produces
  Warehouse ||--o{ InventoryItem : stores
  ReliefPlan ||--o{ InventoryReservation : reserves
  InventoryItem ||--o{ InventoryReservation : locks
  ReliefPlan ||--o{ Approval : requires
  ReliefPlan ||--o{ ReliefOrder : fulfills
  ReliefOrder ||--o{ OrderItem : contains
  ReliefOrder ||--o{ Delivery : dispatches
  Vehicle ||--o{ Delivery : executes
  Driver ||--o{ Delivery : operates
  Delivery ||--o{ DeliveryEvent : logs
```

### Transaction & Concurrency Guarantees
- **Inventory Reservation**: Uses `prisma.$transaction` with optimistic version checks (`version = currentVersion` AND `quantityOnHand >= quantityReserved + requested`) so concurrent approvals can never oversell stock.
- **Order & Delivery Creation**: Enforces `idempotencyKey` uniqueness on `ReliefOrder`, `InventoryReservation`, `Delivery`, and `Approval`.
- **Cloud-Only Media**: Only `cloudinaryUrl` and `cloudinaryPublicId` strings are stored; no local binary storage exists.
