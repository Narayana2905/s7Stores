import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { EmptyState, ErrorMessage, LoadingSpinner } from "@/components/common/States";
import { OrderStatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatPrice } from "@/lib/site";

const next = { CONFIRMED: ["OUT_FOR_DELIVERY", "Start delivery"], OUT_FOR_DELIVERY: ["DELIVERED", "Mark delivered"] };

export default function Delivery() {
  const client = useQueryClient();
  const orders = useQuery({ queryKey: ["delivery"], queryFn: () => api("/api/delivery/orders") });
  async function move(id, status) {
    try {
      await api(`/api/delivery/orders/${id}/status`, { method: "PUT", body: { status } });
      await client.invalidateQueries({ queryKey: ["delivery"] });
    } catch (e) {
      toast.error(e.message);
    }
  }
  return (
    <div className="container-page py-12">
      <h1 className="text-4xl font-semibold text-forest">Deliveries</h1>
      {orders.isPending ? (
        <LoadingSpinner />
      ) : orders.isError ? (
        <ErrorMessage>We couldn't load the deliveries.</ErrorMessage>
      ) : orders.data.length === 0 ? (
        <EmptyState title="Nothing to deliver">Confirmed orders appear here.</EmptyState>
      ) : (
        <ul className="mt-8 space-y-4">
          {orders.data.map((o) => (
            <li key={o.id} className="rounded-3xl border border-border bg-card p-6 shadow-soft">
              <div className="flex justify-between gap-3">
                <h2 className="text-xl font-semibold text-forest">Order #{1000 + o.id}</h2>
                <OrderStatusBadge status={o.status.toLowerCase()} />
              </div>
              <p className="mt-2 text-sm">{o.deliveryName} · {o.deliveryPhone}</p>
              <p className="text-sm text-muted-foreground">{o.deliveryAddress}, {o.deliveryCity} {o.deliveryPostalCode}</p>
              <p className="mt-2 font-semibold">{formatPrice(o.total)} · Cash on delivery</p>
              {next[o.status] ? (
                <Button className="mt-3" onClick={() => move(o.id, next[o.status][0])}>{next[o.status][1]}</Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
