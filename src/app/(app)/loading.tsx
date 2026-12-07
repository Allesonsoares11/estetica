export default function Carregando() {
  return (
    <div className="flex justify-center py-16" role="status" aria-label="Carregando">
      <span className="size-8 animate-spin rounded-full border-4 border-primaria-suave border-t-primaria" />
    </div>
  );
}
