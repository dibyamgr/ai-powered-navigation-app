export function ErrorNotice({ error }: { error: Error }) {
  return (
    <p role="alert" className="border-signal border-l-4 pl-3 text-sm">
      {error.message}
    </p>
  );
}
