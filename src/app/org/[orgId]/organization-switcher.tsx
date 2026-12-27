"use client";

import { useRouter } from "next/navigation";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { organizationHome } from "@/lib/paths";

export function OrganizationSwitcher({
  organizations,
  currentId,
}: {
  organizations: { id: string; name: string }[];
  currentId: string;
}) {
  const router = useRouter();
  return (
    <NativeSelect
      aria-label="Organization"
      className="max-w-full"
      value={currentId}
      onChange={(event) => router.push(organizationHome(event.target.value))}
    >
      {organizations.map(({ id, name }) => (
        <NativeSelectOption key={id} value={id}>
          {name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
