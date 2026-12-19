import { runVkBroadcastMaintenance as runLegacyVkBroadcastMaintenance } from "./telegram-center-vk-maintenance.js";
import { resolveVkAccessToken } from "./telegram-center-vk-auth.js";

export async function runVkBroadcastMaintenance(env,options={}){
  let token;
  try{
    token=await resolveVkAccessToken(env);
  }catch(error){
    return loginFailed(env,error,"vk_auth_failed");
  }
  let result=await runLegacyVkBroadcastMaintenance({DB:env.DB,VK_ACCESS_TOKEN:token},options);
  if(!result?.ok&&/VK video\.get 5:|authorization failed/i.test(String(result?.error||""))){
    try{
      token=await resolveVkAccessToken(env,{force:true,rejected:token});
      result=await runLegacyVkBroadcastMaintenance({DB:env.DB,VK_ACCESS_TOKEN:token},options);
    }catch(error){
      return loginFailed(env,error,"vk_refresh_failed");
    }
  }
  return result;
}

// No VK key: the sync stops before it asks VK anything. It used to leave no trace, so the server copy ran without
// VK_REFRESH_TOKEN for a week (11–18 Dec 2026) and vk/status still showed the last good sync with no error.
async function loginFailed(env,error,fallback){
  const message=String(error?.message||error||fallback);
  console.error("VK login failed, the broadcasts are not synced:",message);
  try{
    await env?.DB?.prepare(`INSERT INTO data_core_meta(meta_key,meta_value,updated_at) VALUES('hoh_vk_video_last_error',?,CURRENT_TIMESTAMP)
      ON CONFLICT(meta_key) DO UPDATE SET meta_value=excluded.meta_value,updated_at=CURRENT_TIMESTAMP`)
      .bind(JSON.stringify({at:new Date().toISOString(),error:message})).run();
  }catch(writeError){
    console.error("VK login error was not saved",writeError);
  }
  return {ok:false,error:message};
}
