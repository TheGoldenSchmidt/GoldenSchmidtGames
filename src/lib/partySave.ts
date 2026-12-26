import type { RoomState } from "../../shared/types";

/** The own seat in a running party, for „Partie fortsetzen“ on the start screen. */
export const PARTY_ONLINE_SAVE="spielraum.party.online.v1";
export interface PartySavedSession {code:string;partyToken:string;gameId?:RoomState["config"]["gameId"]}
export function readPartySave<T>(key:string):T|undefined {try{return JSON.parse(localStorage.getItem(key)??"null")??undefined;}catch{return undefined;}}
