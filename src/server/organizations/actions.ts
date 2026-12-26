"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { parseForm } from "@/server/form";
import { createOrganizationSchema } from "./schema";
import { createOrganization } from "./service";

export async function createOrganizationAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(createOrganizationSchema, formData);
  if (form.state) return form.state;

  const organizationId = await createOrganization(form.data);
  redirect(`/org/${organizationId}/members`);
}
