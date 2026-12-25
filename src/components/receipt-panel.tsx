"use client";
import type { ReactElement } from "react";
import { Paperclip } from "lucide-react";
import { ManagerPanel } from "./manager-panel";
import { SavedReceipt } from "./receipt-photo";

export function ReceiptPanel({ transactionId, canEdit, trigger }: { transactionId: string; canEdit: boolean; trigger: ReactElement }) {
  return <ManagerPanel title="Receipt" description="A private copy for members of this workspace." icon={Paperclip} trigger={trigger}>
    <SavedReceipt transactionId={transactionId} canEdit={canEdit} />
  </ManagerPanel>;
}
