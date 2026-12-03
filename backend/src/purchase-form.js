import { z } from "zod";

const fieldTypes = ["text", "phone", "email", "number", "select", "textarea", "date"];

export const purchaseFormFieldSchema = z.object({
  key: z.string().trim().regex(/^[a-z][a-z0-9_]{0,39}$/),
  label: z.string().trim().min(1).max(80),
  placeholder: z.string().trim().max(120).optional().default(""),
  type: z.enum(fieldTypes),
  required: z.boolean().optional().default(false),
  options: z.array(z.string().trim().min(1).max(80)).max(25).optional().default([])
}).superRefine((field, context) => {
  if (field.type === "select" && !field.options.length) {
    context.addIssue({ code: "custom", path: ["options"], message: "Add at least one dropdown option." });
  }
  if (field.type !== "select" && field.options.length) {
    context.addIssue({ code: "custom", path: ["options"], message: "Options are only supported for dropdown fields." });
  }
  if (new Set(field.options.map((option) => option.toLowerCase())).size !== field.options.length) {
    context.addIssue({ code: "custom", path: ["options"], message: "Dropdown options must be unique." });
  }
});

export const purchaseFormFieldsSchema = z.array(purchaseFormFieldSchema).max(30)
  .superRefine((fields, context) => {
    if (new Set(fields.map(({ key }) => key)).size !== fields.length) {
      context.addIssue({ code: "custom", message: "Purchase form field keys must be unique." });
    }
  });

export const purchaseFormAnswersSchema = z.record(z.string(), z.string().max(2000)).optional().default({});

export function validatePurchaseFormAnswers(fields, answers) {
  const allowedKeys = new Set(fields.map(({ key }) => key));
  if (Object.keys(answers).some((key) => !allowedKeys.has(key))) {
    return { error: "The purchase form changed. Refresh the storefront and try again." };
  }

  const values = [];
  for (const field of fields) {
    const submittedValue = Object.prototype.hasOwnProperty.call(answers, field.key)
      ? answers[field.key]
      : "";
    const value = submittedValue.trim();
    if (field.required && !value) {
      return { error: `${field.label} is required.` };
    }
    if (!value) continue;
    if (field.type === "email" && !z.string().email().safeParse(value).success) {
      return { error: `Enter a valid ${field.label.toLowerCase()}.` };
    }
    if (field.type === "number" && !Number.isFinite(Number(value))) {
      return { error: `Enter a valid number for ${field.label.toLowerCase()}.` };
    }
    if (field.type === "select" && !field.options.includes(value)) {
      return { error: `Choose a valid option for ${field.label.toLowerCase()}.` };
    }
    if (field.type === "date") {
      const date = new Date(`${value}T00:00:00.000Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        return { error: `Enter a valid date for ${field.label.toLowerCase()}.` };
      }
    }
    values.push({ key: field.key, label: field.label, value });
  }

  return { values };
}
