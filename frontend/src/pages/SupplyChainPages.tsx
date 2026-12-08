import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { InventoryItemRecord, SupplierRecord, WarehouseRecord } from '../lib/types';
import { toast } from '../lib/toast';
import { ACTION_ROLES, hasRole } from '../lib/rbac';
import { useAuthStore } from '../store/authStore';
import { Button, Card, CardHeader, StatusBadge, SimulatedBadge } from '../components/ui/primitives';

export function InventoryPage() {
  const role = useAuthStore((s) => s.user?.role);
  const canAdjust = hasRole(role, ACTION_ROLES.adjustInventory);
  const queryClient = useQueryClient();
  const { data: items = [], isLoading, isError } = useQuery({
    queryKey: ['resources'],
    queryFn: () => apiFetch<InventoryItemRecord[]>('/resources'),
  });

  const adjustMutation = useMutation({
    mutationFn: ({ id, delta }: { id: string; delta: number }) =>
      apiFetch(`/resources/${id}/adjust`, {
        method: 'PATCH',
        body: JSON.stringify({ delta, reason: 'Manual warehouse audit adjustment' }),
      }),
    onSuccess: (_res, { delta }) => {
      toast.success(`Stock adjusted by ${delta > 0 ? '+' : ''}${delta}.`);
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
  const adjustingId = adjustMutation.isPending ? adjustMutation.variables?.id : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#12304A]">Resource Inventory</h1>
        <p className="text-xs text-[#64748B]">
          Real-time stock levels, active reservations, expiry validation, and overselling protection.
        </p>
      </div>

      <Card>
        <CardHeader title="Warehouse Stock Batches" />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
              <tr>
                <th className="px-4 py-3">SKU / Batch</th>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Warehouse</th>
                <th className="px-4 py-3">On Hand</th>
                <th className="px-4 py-3">Reserved</th>
                <th className="px-4 py-3">Available</th>
                <th className="px-4 py-3">Status</th>
                {canAdjust && <th className="px-4 py-3">Adjust</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {isLoading ? (
                <tr><td colSpan={8} className="px-4 py-6 text-[#64748B]">Loading inventory...</td></tr>
              ) : isError ? (
                <tr><td colSpan={8} className="px-4 py-6 text-[#DC2626]">Failed to load inventory. Refresh to try again.</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-6 text-[#64748B]">No inventory batches recorded yet.</td></tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3 font-mono font-medium text-[#2563EB]">{item.sku} / {item.batchNumber}</td>
                    <td className="px-4 py-3 font-semibold text-[#12304A]">{item.name}</td>
                    <td className="px-4 py-3 text-[#64748B]">{item.warehouse?.name}</td>
                    <td className="px-4 py-3 font-mono">{item.quantityOnHand} {item.unit}</td>
                    <td className="px-4 py-3 font-mono text-amber-600">{item.quantityReserved}</td>
                    <td className="px-4 py-3 font-mono font-bold text-[#0D9488]">{item.availableQuantity}</td>
                    <td className="px-4 py-3">
                      {item.isExpired ? (
                        <StatusBadge status="EXPIRED" />
                      ) : item.isLowStock ? (
                        <StatusBadge status="LOW_STOCK" />
                      ) : (
                        <StatusBadge status="AVAILABLE" />
                      )}
                    </td>
                    {canAdjust && (
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          <Button size="sm" variant="secondary" disabled={adjustingId === item.id} onClick={() => adjustMutation.mutate({ id: item.id, delta: 100 })}>
                            +100
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={adjustingId === item.id || (item.availableQuantity ?? item.quantityOnHand) < 50}
                            title={(item.availableQuantity ?? item.quantityOnHand) < 50 ? 'Not enough unreserved stock to remove 50 units' : undefined}
                            onClick={() => adjustMutation.mutate({ id: item.id, delta: -50 })}
                          >
                            -50
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function WarehousesPage() {
  const role = useAuthStore((s) => s.user?.role);
  const canToggleWarehouse = hasRole(role, ACTION_ROLES.toggleWarehouse);
  const queryClient = useQueryClient();
  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => apiFetch<WarehouseRecord[]>('/warehouses'),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isAvailable }: { id: string; isAvailable: boolean }) =>
      apiFetch(`/warehouses/${id}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable }),
      }),
    onSuccess: (_res, { isAvailable }) => {
      toast.success(`Warehouse marked ${isAvailable ? 'available' : 'unavailable'}.`);
      queryClient.invalidateQueries({ queryKey: ['warehouses'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#12304A]">Warehouse Management</h1>
        <p className="text-xs text-[#64748B]">Regional depots, storage capacity, and operational availability toggles.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {warehouses.map((wh) => (
          <Card key={wh.id} interactive className="p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono text-xs font-semibold text-[#2563EB]">{wh.code}</div>
                <h3 className="mt-1 text-sm font-bold text-[#12304A]">{wh.name}</h3>
              </div>
              <SimulatedBadge isSimulated={wh.isSimulated} />
            </div>
            <p className="mt-2 text-xs text-[#64748B]">{wh.address}</p>
            <div className="mt-4 flex items-center justify-between text-xs">
              <span className="text-[#64748B]">Capacity: {Number(wh.capacityKg ?? 0).toLocaleString()} kg</span>
              <StatusBadge status={wh.isAvailable ? 'AVAILABLE' : 'OUT_OF_SERVICE'} />
            </div>
            {canToggleWarehouse && (
              <div className="mt-4">
                <Button
                  size="sm"
                  variant={wh.isAvailable ? 'secondary' : 'success'}
                  disabled={toggleMutation.isPending && toggleMutation.variables?.id === wh.id}
                  onClick={() => toggleMutation.mutate({ id: wh.id, isAvailable: !wh.isAvailable })}
                >
                  {wh.isAvailable ? 'Mark Unavailable' : 'Mark Available'}
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

export function SuppliersPage() {
  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => apiFetch<SupplierRecord[]>('/suppliers'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#12304A]">Supplier Management</h1>
        <p className="text-xs text-[#64748B]">Secondary emergency replenishment suppliers and lead times.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {suppliers.map((s) => (
          <Card key={s.id} interactive className="p-5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-[#0D9488]">{s.code}</span>
              <SimulatedBadge isSimulated={s.isSimulated} />
            </div>
            <h3 className="mt-1 text-sm font-bold text-[#12304A]">{s.name}</h3>
            <div className="mt-2 space-y-1 text-xs text-[#64748B]">
              <div>Contact: {s.contactName} ({s.contactPhone})</div>
              <div>Lead Time: {s.leadTimeHours} hours</div>
              <div>Categories: {(s.categories || []).join(', ')}</div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
