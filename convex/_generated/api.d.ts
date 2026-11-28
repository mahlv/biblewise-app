/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as bible from "../bible.js";
import type * as comments from "../comments.js";
import type * as data_seedData from "../data/seedData.js";
import type * as lib_notify from "../lib/notify.js";
import type * as lib_requireUser from "../lib/requireUser.js";
import type * as notifications from "../notifications.js";
import type * as prayers from "../prayers.js";
import type * as recordings from "../recordings.js";
import type * as seed from "../seed.js";
import type * as sermons from "../sermons.js";
import type * as subscriptions from "../subscriptions.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  bible: typeof bible;
  comments: typeof comments;
  "data/seedData": typeof data_seedData;
  "lib/notify": typeof lib_notify;
  "lib/requireUser": typeof lib_requireUser;
  notifications: typeof notifications;
  prayers: typeof prayers;
  recordings: typeof recordings;
  seed: typeof seed;
  sermons: typeof sermons;
  subscriptions: typeof subscriptions;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
