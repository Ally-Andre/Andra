import{ NextResponse } from "next/server";
import type{ NextRequest } from "next/server";
import{ createClient } from "@/lib/supabase/server";

export async function GET(request:NextRequest){
    const code=request.nextUrl.searchParams.get("code");

    const redirectTo=request.nextUrl.clone();

    redirectTo.search="";

    if(code){
        const supabase=await createClient();

        const {error}=await supabase.auth.exchangeCodeForSession(
            code
        );

        if(!error){
            redirectTo.pathname="/dashboard";

            const response=NextResponse.redirect(redirectTo);

            response.headers.set("Cache-Control","no-store");

            return response;
        }
    }

    redirectTo.pathname="/auth/login";
    redirectTo.searchParams.set("error","confirmation");

    const response=NextResponse.redirect(redirectTo);

    response.headers.set("Cache-Control","no-store");

    return response;
}