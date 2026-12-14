import {releaseHtml} from './release-build.mjs'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {Script} from 'node:vm'
const room='961b5555-adee-4a51-b7d5-d3b223d61777'
const owner='6328de55-76d1-46dc-921f-4f42c73bf211'
let html=releaseHtml
const original=html.match(/const OFFICIAL_AUDIT_ROOM_ID="([^"]+)"/)[1]
assert.notEqual(original,room)
html=html.replaceAll(original,room)
.replace(/async function prepareTrialSpace[\s\S]*?(?=function mountSharing)/,'')
.replace(/   const target=uid===OFFICIAL_EXPECTED_OWNER_ID[^\n]*/,`   if(uid!==OFFICIAL_EXPECTED_OWNER_ID)throw new TrialError('検証用ルームの所有者でログインしてください。')
   const target=OFFICIAL_AUDIT_ROOM_ID`)
.replace('if(!destination||args.p_room_id', 'if(destination!==OFFICIAL_AUDIT_ROOM_ID||owner!==OFFICIAL_EXPECTED_OWNER_ID||args.p_room_id')
.replace('legacy:localStorage','legacy:null')
.replace('const scopedStorage=raw=>accountStorage(raw,uid)',"const scopedStorage=raw=>accountStorage(accountStorage(raw,allowedRoom),uid)")
.replaceAll('mahjong_v4_update_meta','mahjong_v4_trial_meta')
.replace('id="signup"','hidden id="signup"')
.replace(/   async signUp\(body\)\{[\s\S]*?signInWithPassword:body/,"   signInWithPassword:body")
.replace('初めての方は「新規アカウント作成」から登録できます。','以前のテストと同じアカウントでログインしてください。')
.replace('ログインすると対局履歴と成績が自動で開きます。','T6の検証用ルームでのみ保存・同期します。正式版の対局は表示されません。')
.replace('<strong>v4.0</strong>','<strong>v4.0 T14.1　実機確認用</strong>')
.replace('対局記録は自動で同期されます。','検証用ルームで自動同期します。')
.replace('v4.0<\\/span>', 'v4.0 T14.1 検証用<\\/span>')
.replace('v4.0 ｜','T14.1 ｜')
assert(html.includes('v4.0 T14.1 検証用')&&html.includes('legacy:null')&&html.includes('accountStorage(accountStorage(raw,allowedRoom),uid)'))
assert(!html.includes(original)&&!html.includes('create_room')&&!html.includes('/auth/v1/signup')&&!html.includes('mahjong_v4_update_meta'))
export const source=html.split('<script>(function(){')[1].split('})();</script>')[0]
new Script('(function(){'+source+'})()')
writeFileSync('mahjong-v4-T14.1.html',html)
const sql=readFileSync('v4/account-meta.sql','utf8').split('create or replace function public.mahjong_v4_update_meta')[1].split('revoke all')[0]
const body=sql.replace('if u is null or p_room_id is null then',`if u is distinct from '${owner}'::uuid or p_room_id is distinct from '${room}'::uuid
 or p_new_meta->>'trial' is distinct from 'mahjong-v4-t6'
 or p_expected_meta->>'trial' is distinct from 'mahjong-v4-t6' then`)
writeFileSync('t14.sql',`create schema mahjong_t14;
revoke all on schema mahjong_t14 from public,anon;
grant usage on schema mahjong_t14 to authenticated;
create function mahjong_t14.save_meta${body}
revoke all on function mahjong_t14.save_meta(uuid,integer,jsonb,jsonb) from public,anon;
grant execute on function mahjong_t14.save_meta(uuid,integer,jsonb,jsonb) to authenticated;
create function public.mahjong_v4_trial_meta(p_room_id uuid,p_expected_version integer,p_expected_meta jsonb,p_new_meta jsonb) returns integer language sql security invoker set search_path='' as $$
 select mahjong_t14.save_meta(p_room_id,p_expected_version,p_expected_meta,p_new_meta)
$$;
revoke all on function public.mahjong_v4_trial_meta(uuid,integer,jsonb,jsonb) from public,anon;
grant execute on function public.mahjong_v4_trial_meta(uuid,integer,jsonb,jsonb) to authenticated;
`)
