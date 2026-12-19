import type{ ReactNode } from "react";
import AppShell from "@/components/layout/AppShell";

interface AthleteLayoutProps{
    children:ReactNode;
}

export default function AthleteLayout({
    children,
}:AthleteLayoutProps){
    return (
        <AppShell>
            {children}
        </AppShell>
    );
}
