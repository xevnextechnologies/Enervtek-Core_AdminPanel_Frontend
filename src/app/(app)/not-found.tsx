import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-2 text-[20px] font-semibold">This page doesn&apos;t exist</h1>
      <p className="mt-2 text-[13.5px] text-muted">It may have been moved, or you may not have access to it.</p>
      <ButtonLink href="/" className="mt-6">Back to the dashboard</ButtonLink>
    </div>
  );
}
