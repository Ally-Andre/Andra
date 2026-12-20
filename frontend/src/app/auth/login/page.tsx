import AuthForm from "../AuthForm";

interface LoginPageProps{
    searchParams:Promise<{
        error?:string;
    }>;
}

export default async function Login({
    searchParams,
}:LoginPageProps){
    const params=await searchParams;

    return (
        <AuthForm
            mode="login"
            initialError={params.error==="confirmation"
                ?"Your confirmation link is invalid or has expired."
                :""}
        />
    );
}