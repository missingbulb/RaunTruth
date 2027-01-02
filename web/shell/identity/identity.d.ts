import type { Markup } from "../../base/dom.js";
import type { StoreAccess } from "../../storage/store_contract.js";
import type { StoreKind } from "../../base/log_codes.js";
import type { Guide } from "../guide.js";

/** Who someone is at the company they signed in with; id: null where the company's emails name its accounts */
export type User = { id?: string | null; name: string; email: string; picture: string | null };
/** What has another token with no window, and until when it does */
export type Renews = { by: string; until: number };
/** scopes: what the token may do, as the company said; asked: what it was asked for; renews: null where only the window renews it */
export type Tokens = { token: string; until: number; scopes: string; asked: string; renews?: Renews | null };
/** A request in the person's name: the company's answer, or an Error with its status; writes: whether it changes anything there */
export type Send = (url: string, init?: RequestInit & { headers?: Record<string, string> }, o?: { writes?: boolean }) => Promise<Response>;
/** The one file of a person's settings, in their own storage (req/shell/account/settings-apart); read and replace meet one gone with a status of 404 */
export type SettingsFile = {
  find(): Promise<string | null>;
  make(body: string): Promise<string>;
  read(id: string): Promise<Record<string, unknown> | null>;
  replace(id: string, body: string): Promise<unknown>;
};
/** A company whose account may be who the person is (req/shell/account/sign-in) */
export interface Identity {
  kind: string;
  /** the storage system whose files its accounts open */
  store: string;
  name: string;
  /** the browser key who is signed in with it is kept under, and what the page calls that key */
  key: string;
  keyLabel: string;
  offered: boolean;
  logo: Markup;
  /** where the settings are, as the page says it: kept, the Settings dialog's line; waiting, what waits for a sign-in; server, whom the calls are to */
  settings: { kept: string; waiting: string; place: string; server: string };
  /** the guide to its windows shown before a first sign-in, null where they need none */
  guide: Guide | null;
  /** what asking takes, loaded; loaded(): whether a click can ask at once */
  ready(): Promise<unknown>;
  loaded(): boolean;
  /** whether its window, closed, says nothing, so that asking again starts afresh */
  silent: boolean;
  /** in the person's click: its window. first: they are not known yet; anew: asked for the permissions again; another: they are known, and want
   *  to choose another account; fails with the words that say why */
  ask(o: { first?: boolean; anew?: boolean; another?: boolean; email?: string }): Promise<Tokens & { user?: User }>;
  /** another token with no window, where the company gives one so; fails with its status where it will not any more */
  renew?(by: Renews): Promise<Tokens>;
  /** asked where its window's answer did not say */
  who(send: Send): Promise<User>;
  /** whether the permissions a token has are what the page asks for now */
  enough(t: { scopes?: string; asked?: string }): boolean;
  writes(t: { scopes?: string }): boolean;
  /** the status an answer of its stands for, where it does not say it by number */
  status(r: Response): Promise<number>;
  file(o: { send: Send; tells: (kind: StoreKind, v: string) => void }): SettingsFile;
  /** why renewing a sign-in flashes its window (req/shell/account/flicker) */
  access: StoreAccess;
  /** the ids the person gave the site leave over, in the company's own window */
  permit(ids: string[], token: string): Promise<string[]>;
}
