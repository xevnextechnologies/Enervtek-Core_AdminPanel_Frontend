import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-6">
      <div className="text-center">
        <p className="eyebrow">404</p>
        <h1 className="mt-2 text-[22px] font-semibold">Page not found</h1>
        <ButtonLink href="/" className="mt-6">Go to the dashboard</ButtonLink>
      </div>
    </div>
  );
}
