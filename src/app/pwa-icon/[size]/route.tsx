import { ImageResponse } from "next/og";
import { IconeApp } from "@/lib/pwa-icone";

const TAMANHOS = ["192", "512", "maskable-512"] as const;

export function generateStaticParams() {
  return TAMANHOS.map((size) => ({ size }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  if (!(TAMANHOS as readonly string[]).includes(size)) {
    return new Response("Not found", { status: 404 });
  }
  const mascaravel = size.startsWith("maskable");
  const px = mascaravel ? 512 : Number(size);
  return new ImageResponse(<IconeApp tamanho={px} arredondado={!mascaravel} />, { width: px, height: px });
}
