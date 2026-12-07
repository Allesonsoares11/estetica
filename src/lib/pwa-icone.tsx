/** Desenho do ícone do app (usado pelo ImageResponse para gerar PNGs do PWA). */
export function IconeApp({ tamanho, arredondado = true }: { tamanho: number; arredondado?: boolean }) {
  return (
    <div
      style={{
        width: tamanho,
        height: tamanho,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(135deg, #c98a93 0%, #a8616d 100%)",
        borderRadius: arredondado ? tamanho * 0.22 : 0,
        color: "#ffffff",
        fontSize: tamanho * 0.58,
        fontFamily: "Georgia, serif",
        fontWeight: 400,
      }}
    >
      E
    </div>
  );
}
