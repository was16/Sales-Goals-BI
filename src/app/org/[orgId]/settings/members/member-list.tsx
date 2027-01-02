"use client";

import { useState } from "react";
import { useTexts } from "@/components/language";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  FormDialogContent,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { initials } from "@/lib/initials";
import { ALL_PERMISSIONS, type Permission } from "@/lib/permissions";
import { commonTexts } from "@/texts/common";
import { membersTexts } from "@/texts/members";
import { organizationTexts } from "@/texts/organization";
import { InviteDialog } from "./invite-dialog";
import { PermissionsForm } from "./permissions-form";

type Member = {
  id: string;
  name: string;
  role: "owner" | "manager" | "seller";
  permissions: Permission[];
};

export function MemberList({
  organizationId,
  organizationName,
  members,
  canInvite,
}: {
  organizationId: string;
  organizationName: string;
  members: Member[];
  canInvite: boolean;
}) {
  const texts = useTexts(membersTexts);
  const common = useTexts(commonTexts);
  const { roles } = useTexts(organizationTexts);
  const [success, setSuccess] = useState("");

  /** What the person can do, in a few words. */
  function accessText({ role, permissions }: Member) {
    if (role === "owner") return texts.ownerAccess;
    if (role === "manager") return texts.managerAccess;
    return texts.sellerAccess(String(permissions.length), String(ALL_PERMISSIONS.length));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{texts.title}</h2>
        </CardTitle>
        <CardDescription className="wrap-anywhere">
          {texts.description(organizationName)}
        </CardDescription>
        {canInvite && (
          <CardAction>
            <InviteDialog organizationId={organizationId} />
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-4">
        {/* Always present, so that screen readers notice when its text changes. */}
        <p role="status" className="font-medium wrap-anywhere empty:hidden">
          {success}
        </p>
        <Table>
          <TableHeader>
            {/* On phones, with less space, so that the table fits its card at 360 px. */}
            <TableRow>
              <TableHead className="max-sm:pr-1.5 max-sm:pl-0">{texts.name}</TableHead>
              <TableHead className="max-sm:px-0">{texts.role}</TableHead>
              <TableHead className="hidden sm:table-cell">{texts.access}</TableHead>
              <TableHead className="max-sm:px-0">
                <span className="sr-only">{common.actions}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((member) => (
              <TableRow key={member.id}>
                <TableCell className="whitespace-normal max-sm:pr-1.5 max-sm:pl-0">
                  <span className="flex items-center gap-2.5 max-sm:gap-1.5">
                    <span
                      aria-hidden
                      className="grid size-8 shrink-0 place-items-center rounded-full bg-tint text-xs font-semibold text-link ring-1 ring-tint-border ring-inset"
                    >
                      {initials(member.name)}
                    </span>
                    <span className="grid min-w-0">
                      <span className="font-medium wrap-anywhere">{member.name}</span>
                      <span className="text-muted-foreground sm:hidden">{accessText(member)}</span>
                    </span>
                  </span>
                </TableCell>
                <TableCell className="max-sm:px-0">
                  <Badge variant="secondary">{roles[member.role]}</Badge>
                </TableCell>
                <TableCell className="hidden whitespace-normal text-muted-foreground sm:table-cell">
                  {accessText(member)}
                </TableCell>
                <TableCell className="text-right max-sm:px-0">
                  {member.role === "seller" && (
                    <PermissionsDialog
                      organizationId={organizationId}
                      member={member}
                      onOpen={() => setSuccess("")}
                      onSaved={() => setSuccess(texts.permissionsSaved(member.name))}
                    />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function PermissionsDialog({
  organizationId,
  member: { id, name, permissions },
  onOpen,
  onSaved,
}: {
  organizationId: string;
  member: Member;
  onOpen: () => void;
  onSaved: () => void;
}) {
  const texts = useTexts(membersTexts);
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        if (open) onOpen();
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-sm:px-2"
          aria-label={texts.permissionsOf(name)}
        >
          {texts.permissions}
        </Button>
      </DialogTrigger>
      <FormDialogContent isBusy={isSaving} className="max-w-[42rem]">
        <DialogTitle className="wrap-anywhere">{texts.permissionsOf(name)}</DialogTitle>
        <DialogDescription>{texts.sellersAlwaysSee}</DialogDescription>
        <PermissionsForm
          organizationId={organizationId}
          sellerId={id}
          granted={permissions}
          onPendingChange={setIsSaving}
          onSaved={() => {
            setIsOpen(false);
            onSaved();
          }}
        />
      </FormDialogContent>
    </Dialog>
  );
}
