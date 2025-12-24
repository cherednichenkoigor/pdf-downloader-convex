/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as actions_download from "../actions/download.js";
import type * as downloaders_allowlist from "../downloaders/allowlist.js";
import type * as downloaders_default from "../downloaders/default.js";
import type * as downloaders_index from "../downloaders/index.js";
import type * as downloaders_tandfonline from "../downloaders/tandfonline.js";
import type * as downloaders_types from "../downloaders/types.js";
import type * as files from "../files.js";
import type * as http from "../http.js";
import type * as lib_browser from "../lib/browser.js";
import type * as lib_unpaywall from "../lib/unpaywall.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  "actions/download": typeof actions_download;
  "downloaders/allowlist": typeof downloaders_allowlist;
  "downloaders/default": typeof downloaders_default;
  "downloaders/index": typeof downloaders_index;
  "downloaders/tandfonline": typeof downloaders_tandfonline;
  "downloaders/types": typeof downloaders_types;
  files: typeof files;
  http: typeof http;
  "lib/browser": typeof lib_browser;
  "lib/unpaywall": typeof lib_unpaywall;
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
