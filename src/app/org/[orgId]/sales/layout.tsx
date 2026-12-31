/** The list and, over it, the sale that was opened from it. */
export default function SalesLayout({ children, modal }: LayoutProps<"/org/[orgId]/sales">) {
  return (
    <>
      {children}
      {modal}
    </>
  );
}
