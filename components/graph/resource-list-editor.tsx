"use client";

import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton } from "@/components/graph/confirm-button";
import { makeId, type ResourceModel } from "@/lib/module-model";
import { useDraft } from "@/lib/use-draft";

function ResourceRow({
  resource,
  onChange,
  onRemove,
}: {
  resource: ResourceModel;
  onChange: (resource: ResourceModel) => void;
  onRemove: () => void;
}) {
  const [name, setName] = useDraft(resource.name, (next) => onChange({ ...resource, name: next }));
  const [description, setDescription] = useDraft(resource.description, (next) =>
    onChange({ ...resource, description: next })
  );

  return (
    <Card className="rounded-2xl">
      <CardContent className="space-y-2 p-3">
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Resource name"
        />
        <Textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Resource description"
          className="min-h-[80px]"
        />
        <div className="flex justify-end">
          <ConfirmButton
            size="sm"
            variant="ghost"
            onConfirm={onRemove}
            confirmLabel="Delete?"
            title="Delete resource"
          >
            <Trash2 className="h-4 w-4" />
          </ConfirmButton>
        </div>
      </CardContent>
    </Card>
  );
}

export function ResourceListEditor({
  title,
  items,
  onChange,
}: {
  title: string;
  items: ResourceModel[];
  onChange: (items: ResourceModel[]) => void;
}) {
  const addItem = () =>
    onChange([
      ...items,
      {
        id: makeId(),
        name: `${title.slice(0, -1)} ${items.length + 1}`,
        description: "",
        contracts: [],
      },
    ]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium">{title}</div>
        <Button size="sm" variant="outline" onClick={addItem}>
          <Plus className="mr-1 h-4 w-4" /> Add
        </Button>
      </div>
      <div className="space-y-3">
        {items.length === 0 && (
          <div className="text-sm text-muted-foreground">No {title.toLowerCase()} yet.</div>
        )}
        {items.map((item) => (
          <ResourceRow
            key={item.id}
            resource={item}
            onChange={(updated) =>
              onChange(items.map((current) => (current.id === updated.id ? updated : current)))
            }
            onRemove={() => onChange(items.filter((current) => current.id !== item.id))}
          />
        ))}
      </div>
    </div>
  );
}
