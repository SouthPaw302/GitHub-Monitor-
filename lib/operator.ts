import {auth,authConfigured,isAuthorizedGitHubLogin} from "@/auth";
export async function operatorLogin(){
  if(!authConfigured)return null;
  const session=await auth();
  const login=session?.user?.githubLogin;
  return isAuthorizedGitHubLogin(login)?login:null;
}
