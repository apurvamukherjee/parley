/**
 * iOS and Android pickers only know file types they have a registered type for, and .jsonl has none,
 * so with an accept list those files show greyed out in Files. Touch devices get no filter instead;
 * anything that isn't JSONL is skipped line by line on import.
 */
export const FILE_ACCEPT =
  typeof matchMedia === 'function' && matchMedia('(any-pointer: coarse)').matches ? undefined : '.jsonl,.ndjson,.json,.txt'
