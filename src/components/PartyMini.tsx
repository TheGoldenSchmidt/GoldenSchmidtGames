import type { PartyAction, PartyGame, PartyUnityReport } from "../../shared/party";
import type { ArenaInput } from "../../shared/partyArena";
import { PartyArena } from "./PartyArena";
import { MatchStage, type MatchUi } from "../matches/MatchStage";
import type { MatchInput } from "../../shared/matches/types";

interface MiniProps {game:PartyGame;id:string;now:number;send:(action:PartyAction)=>void;control?:(input:ArenaInput|MatchInput,reliable?:boolean)=>void;busy?:boolean;matchUi?:MatchUi;unityReport?:(report:PartyUnityReport)=>void}
export function PartyMini(props:MiniProps) {
  if(props.game.mini?.match)return <MatchStage game={props.game} id={props.id} now={props.now} control={props.control??(()=>{})} busy={props.busy} unityReport={props.unityReport} {...props.matchUi}/>;
  return props.game.mini?.arena?<PartyArena game={props.game} id={props.id} now={props.now} control={props.control??(()=>{})} busy={props.busy} {...props.matchUi}/>:null;
}
