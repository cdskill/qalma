import { connectQalmaAgent, type QalmaAgent } from '@qalma/editor/ai';
import type { AgUiSession, AgUiToolMessage } from './contracts';
import { Turn } from './turn';

export type {
  AgUiEvents,
  AgUiRequest,
  AgUiSession,
  AgUiToolEvent,
  AgUiToolMessage,
} from './contracts';

/** Keep one session per conversation, including across transport reconnects. */
export function createAgUiSession(
  onResult: (message: AgUiToolMessage) => void,
): AgUiSession {
  const seen = new Set<string>();
  return {
    connect({ run, ...options }) {
      let active: Turn | undefined;
      const agent: QalmaAgent = connectQalmaAgent({
        ...options,
        async run({ tools, ...request }) {
          const turn = new Turn(seen, onResult);
          active = turn;
          const events = await run({
            ...request,
            tools: tools.map(({ name, description, inputSchema }) => ({
              name,
              description,
              parameters: inputSchema,
            })),
          });
          return turn.read(
            events,
            tools.map((tool) => tool.name),
            request.signal,
          );
        },
      });

      function settle() {
        const status = agent.status();
        if (status === 'ready' || status === 'pending') return;
        active?.finish(
          status === 'applied' ? undefined : (agent.error() ?? status),
        );
        active = undefined;
      }

      return {
        ...agent,
        async propose(instruction, range) {
          active?.finish('superseded');
          active = undefined;
          const ready = await agent.propose(instruction, range);
          settle();
          return ready;
        },
        accept() {
          const applied = agent.accept();
          settle();
          return applied;
        },
        reject() {
          agent.reject();
          settle();
        },
        stop() {
          agent.stop();
          settle();
        },
        destroy() {
          agent.destroy();
          settle();
        },
      };
    },

    async handle(events, tool, signal) {
      const turn = new Turn(seen, onResult);
      let error: string | undefined = 'request';
      let abort: (() => void) | undefined;
      try {
        const read = turn.read(events, [tool.name], signal);
        const cancelled = new Promise<never[]>((resolve) => {
          abort = () => resolve([]);
          signal?.addEventListener('abort', abort, { once: true });
        });
        const calls = await Promise.race([read, cancelled]);
        if (signal?.aborted) {
          error = 'stopped';
          return false;
        }
        if (calls.length !== 1) {
          error = 'invalid-response';
          return false;
        }
        error = 'denied';
        if (tool.execute(calls[0].input) !== true) return false;
        error = undefined;
        return true;
      } catch {
        return false;
      } finally {
        if (abort) signal?.removeEventListener('abort', abort);
        turn.finish(error);
      }
    },
  };
}
