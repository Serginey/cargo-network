import { Alert } from "./Icons";

export function ErrorNotice({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-2.5 rounded-xl border border-danger/20 bg-danger-50 p-3.5 text-sm font-medium text-danger">
      <Alert className="mt-0.5 h-5 w-5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
