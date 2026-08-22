/**
 * Evaluates nested property path from an object context.
 * Supports dot-notation and bracket notation: e.g. "step_1.output.data.items[0].id"
 */
export function getNestedValue(obj: unknown, path: string): unknown {
  if (obj === null || obj === undefined) return undefined;
  if (!path || path.trim() === '') return obj;

  // Normalize array index brackets to dot notation: "items[0].name" -> "items.0.name"
  const normalizedPath = path.replace(/\[(\w+)\]/g, '.$1');
  const keys = normalizedPath.split('.').filter(Boolean);

  let current: unknown = obj;
  for (const key of keys) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/**
 * Replaces token expressions `{{ expression }}` within a single string template.
 * If the template is ONLY a single token expression (e.g. "{{ step_1.output.numericValue }}"),
 * it returns the raw typed value (number, object, boolean) instead of converting to string.
 */
export function interpolateString(template: string, context: Record<string, unknown>): unknown {
  const tokenRegex = /\{\{\s*([^{}]+?)\s*\}\}/g;

  // Check if the entire string is just a single token: "{{ path }}"
  const exactMatch = template.trim().match(/^\{\{\s*([^{}]+?)\s*\}\}$/);
  if (exactMatch) {
    const expression = exactMatch[1].trim();
    const value = getNestedValue(context, expression);
    return value !== undefined ? value : '';
  }

  // Otherwise replace tokens within the string
  return template.replace(tokenRegex, (_match, expression: string) => {
    const trimmed = expression.trim();
    const value = getNestedValue(context, trimmed);
    if (value === undefined || value === null) {
      return '';
    }
    if (typeof value === 'object') {
      return JSON.stringify(value);
    }
    return String(value);
  });
}

/**
 * Recursively interpolates any data structure (string, array, object).
 */
export function interpolateTemplate<T>(template: T, context: Record<string, unknown>): T {
  if (template === null || template === undefined) {
    return template;
  }

  if (typeof template === 'string') {
    return interpolateString(template, context) as unknown as T;
  }

  if (Array.isArray(template)) {
    return template.map((item) => interpolateTemplate(item, context)) as unknown as T;
  }

  if (typeof template === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(template)) {
      result[key] = interpolateTemplate(value, context);
    }
    return result as unknown as T;
  }

  return template;
}

/**
 * Builds the runtime interpolation context combining trigger payload and completed step outputs.
 */
export function buildInterpolationContext(
  triggerPayload: Record<string, unknown>,
  stepOutputs: Record<string, Record<string, unknown>>,
  envVars: Record<string, unknown> = {}
): Record<string, unknown> {
  const context: Record<string, unknown> = {
    trigger: triggerPayload || {},
    env: envVars,
  };

  // Attach each step's output to the context:
  // e.g. context['step_1'] = { output: { ... } }
  for (const [stepId, output] of Object.entries(stepOutputs)) {
    context[stepId] = {
      output: output || {},
    };
  }

  return context;
}
