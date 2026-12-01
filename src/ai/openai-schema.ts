import { zodToJsonSchema } from 'zod-to-json-schema';
import { externalTasks, type ExternalTask } from './external-tasks';

export function openAiOutputFormat(task: ExternalTask) {
  const { $schema: _dialect, ...schema } = zodToJsonSchema(externalTasks[task].schema, { target: 'openAi', $refStrategy: 'none' });
  return { type: 'json_schema', name: task, strict: true, schema };
}

/** Strict output represents absent optional fields as null; app schemas use undefined. */
export function omitNullFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(omitNullFields);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .filter(([, item]) => item !== null).map(([key, item]) => [key, omitNullFields(item)]));
  return value;
}
