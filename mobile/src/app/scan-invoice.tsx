import { ScanCapture } from "../../components/ScanCapture";
import { useLedger } from "../../lib/state";
import { ScanReview } from "../../components/ScanReview";
export default function ScanInvoice() {
  const { scan } = useLedger();
  return scan?.kind === "invoice" ? (
    <ScanReview invoice />
  ) : (
    <ScanCapture kind="invoice" />
  );
}
