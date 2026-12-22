/** A message as the API and the conversation screen pass it around. */
export type ThreadMessage = {
  id: string;
  /** Order in the conversation; read marks are a seq too. */
  seq: number;
  /** "mine" and "theirs" are written by members, "system" by Swapyx. */
  from: "mine" | "theirs" | "system";
  body: string;
  /** Contact details were taken out of it. */
  redacted: boolean;
  /** Set on your own messages: matches the copy shown while sending. */
  clientId: string | null;
  sentAt: string;
};

export type ThreadPage = {
  messages: ThreadMessage[];
  hasMore: boolean;
  /** How far the other member has read, if both share that. */
  seenUpTo: number | null;
  /** Neither can write: one of them blocked the other. */
  blocked: boolean;
};

export const MESSAGE_MAX = 4000;
