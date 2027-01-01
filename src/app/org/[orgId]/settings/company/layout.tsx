import { CompanyMenu } from "../tabs";

export default async function CompanyLayout({
  children,
  params,
}: LayoutProps<"/org/[orgId]/settings/company">) {
  const { orgId } = await params;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[11rem_minmax(0,1fr)] md:gap-6">
      <CompanyMenu organizationId={orgId} />
      {children}
    </div>
  );
}
