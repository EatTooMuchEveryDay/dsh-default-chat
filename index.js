import { homedir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

// A locally linked bundle resolves its own imports from the user's directory.
// Use the copy supplied by the running DSH host for its configuration schema.
const z = createRequire(process.argv[1])('@deepseek-ai/schemastery')

export const Config = z.object({
  directory: z.string().default(join(homedir(), 'agent_base')).volatile(),
})

export function apply(ctx) {
  ctx.inject(['settings'], child => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })
}
