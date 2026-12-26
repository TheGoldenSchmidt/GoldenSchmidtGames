import {test,expect} from '@playwright/test';
import {partyMiniResults,TROPHY_PRICE} from '../../shared/party';
import {matchStarted,minigameMenu,onlineSession,toMini,practiceSession} from './party-session';

for(const motion of ['no-preference','reduce'] as const)test(`Trophäenziel und Münzbelohnung (${motion})`,async({page},info)=>{
  await page.emulateMedia({reducedMotion:motion});
  const session=await onlineSession(page,true);
  try {
    const viewer=await page.evaluate(()=>JSON.parse(localStorage.getItem('spielraum.profile.v1')!).id as string);
    const goal=page.getByRole('complementary',{name:'Dein Trophäenziel'});
    await page.getByRole('button',{name:'Dein Trophäenziel öffnen',exact:true}).click();
    await expect(goal).toContainText(`Noch ${TROPHY_PRICE-10} Münzen bis zum Trophäenkauf`);
    // Both bonus trophies of this game are announced with their current leader.
    await expect(goal.getByRole('heading',{name:'Bonus-Trophäen am Ende'})).toBeVisible();
    await expect(goal).toContainText('Minispiel-Ass');
    await expect(goal).toContainText('Feld 6');
    await expect(goal.getByRole('meter')).toHaveAttribute('value','10');
    await page.keyboard.press('Escape');
    await toMini(session);
    for(const id of session.ids)await session.action({type:'ready'},id);
    await matchStarted(page);
    await session.control(viewer,{x:.2,y:0,ax:0,ay:0,ha:false,hb:false,ca:1,cb:0,cn:0,n:0},100);
    await page.waitForTimeout(200);
    // Match games end as soon as only one player is left in them.
    for(const id of [...session.ids.filter(id=>id!==viewer),viewer])if((await session.state()).partyGame!.phase==='mini-play')await session.action({type:'finish'},id);
    await expect(page.locator('.party-mini-results')).toBeVisible();
    const game=(await session.state()).partyGame!,result=partyMiniResults(game).find(r=>r.player.id===viewer)!;
    expect(result.coins).toBeGreaterThan(0);
    await expect(page.locator('.party-coin-reward')).toContainText(`+${result.coins} Münzen`);
    await expect(page.locator('.party-coin-reward')).toContainText(`jetzt ${result.player.coins}`);
    await page.screenshot({path:info.outputPath('coin-reward.png'),fullPage:false});
    // Every player confirms the result.
    for(const id of session.ids)if((await session.state()).partyGame!.phase==='mini-result')await session.action({type:'next'},id);
    await page.getByRole('button',{name:'Dein Trophäenziel öffnen',exact:true}).click();
    await expect(goal).toContainText(`+${result.coins} Münzen aus dem Minispiel`);
    await expect(goal.getByRole('meter')).toHaveAttribute('value',String(Math.min(TROPHY_PRICE,result.player.coins)));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath('trophy-goal.png'),fullPage:false});
  }finally{session.close();}
});

for(const motion of ['no-preference','reduce'] as const)test(`Übungsrunde mit Lernzielen ohne Wertung im freien Minispiel (${motion})`,async({page},info)=>{
  await page.emulateMedia({reducedMotion:motion});
  const session=await practiceSession(page,'crates');
  try {
    const before=(await session.state()).partyGame!;
    // Everyone in the room is in the same arena; the practice round is marked in the HUD.
    expect(before.mini!.arena!.actors.map(a=>a.id)).toEqual(session.ids);
    await expect(page.locator('.party-action-heading')).toContainText('Übung · zählt nicht');
    const goals=page.getByRole('region',{name:'Lernziele der Übung'});
    await expect(goals.getByLabel('Bewege deine Figur: offen')).toBeVisible();
    await expect(page.locator('.party-action-world')).toHaveAttribute('data-webgl','ready');
    await expect(page.locator('.party-action-countdown')).toHaveCount(0,{timeout:10000});
    await page.keyboard.down('ArrowRight');await page.waitForTimeout(400);await page.keyboard.up('ArrowRight');
    await expect(goals.getByLabel('Bewege deine Figur: geschafft')).toBeVisible();
    await page.keyboard.press('Space');await page.keyboard.press('e');
    await expect(goals).toContainText('Lernziele geschafft!');
    await page.screenshot({path:info.outputPath('practice-goals.png'),fullPage:false});
    // The host ends the practice round for everyone: back to the intro, nothing counts.
    await minigameMenu(page).click();
    await page.getByRole('button',{name:'Übung für alle beenden',exact:true}).click();
    await expect(page.locator('.party-mini-intro').getByRole('status').filter({hasText:'Übungsrunde vorbei'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Ich bin bereit',exact:true})).toBeEnabled();
    const after=(await session.state()).partyGame!;
    expect(after.players).toEqual(before.players);expect(after.competition!.history).toEqual([]);
  }finally{session.close();}
});
