"use client";

import { Modal } from "@/components/common/Modal";
import { DISCORD_INVITE_URL } from "@/components/common/DiscordIcon";
import type { DonationCheckoutResponse } from "@/lib/api";

export function DonationSuccessModal({
  open,
  onClose,
  transaction,
}: {
  open: boolean;
  onClose: () => void;
  transaction: DonationCheckoutResponse | null;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Apoiador VIP" hideDefaultFooter>
      <h2 className="font-display text-3xl">Obrigado por apoiar o AnimeSice!</h2>
      <p className="mt-3 text-mist">
        {transaction?.vipDays ? `Sua contribuição confirmou ${transaction.vipDays} dias de Apoiador VIP.` : "Sua contribuição foi confirmada."}
        {transaction?.supporterVipUntil && ` Seu VIP está ativo até ${new Date(transaction.supporterVipUntil).toLocaleDateString("pt-BR")}.`}
      </p>
      <p className="mt-3 text-sm text-mist">Você pode enviar uma sugestão em Pedidos. A sugestão é voluntária e não garante inclusão nem prioridade editorial.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <a href="/comunidade/pedidos" className="inline-flex min-h-11 items-center bg-signal px-4 text-ink">Ir para Pedidos</a>
        <a href={DISCORD_INVITE_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center border border-hairline px-4">Discord</a>
        <button onClick={onClose} className="min-h-11 px-4">Fechar</button>
      </div>
    </Modal>
  );
}
