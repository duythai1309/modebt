import Image from "next/image";
export function Logo() {
  return (
    <span className="modebt-logo">
      <Image src="/modebt-icon.svg" alt="" width={40} height={40} />
      <strong>Modebt</strong>
    </span>
  );
}
