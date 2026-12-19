"use client";

import type{ ReactNode } from "react";
import Link from "next/link";
import{ usePathname } from "next/navigation";

import AndraLogo from "./AndraLogo";
import AndraIcon,{
    type AndraIconName,
} from "@/components/icons/AndraIcon";

import styles from "./AppShell.module.css";

interface NavigationItem{
    label:string;
    href:string;
    icon:AndraIconName;
}

const primaryNavigation:NavigationItem[]=[
    {label:"Home",href:"/dashboard",icon:"home"},
    {label:"Plan",href:"/training",icon:"calendar"},
    {label:"Andre",href:"/andre",icon:"andre"},
    {label:"Progress",href:"/progress",icon:"progress"},
];

const secondaryNavigation:NavigationItem[]=[
    {label:"Activities",href:"/activities",icon:"running"},
    {label:"Race predictions",href:"/predictions",icon:"race-pace"},
];

const settingsNavigation:NavigationItem={
    label:"Settings",
    href:"/settings",
    icon:"settings",
};

interface AppShellProps{
    children:ReactNode;
}

export default function AppShell({
    children,
}:AppShellProps){
    const pathname=usePathname();

    function isActive(href:string){
        return pathname===href ||
            pathname.startsWith(`${href}/`);
    }

    function navigationLink(
        item:NavigationItem,
        mobile=false,
    ){
        const active=isActive(item.href) ||
            (
                mobile &&
                item.href==="/progress" &&
                secondaryNavigation.some(
                    item=>isActive(item.href)
                )
            );

        return (
            <Link
                key={item.href}
                href={item.href}
                className={[
                    styles.navigationLink,
                    active?styles.active:"",
                    item.icon==="andre"?styles.andre:"",
                ].filter(Boolean).join(" ")}
                aria-current={
                    isActive(item.href)?"page":undefined
                }
            >
                <AndraIcon
                    name={item.icon}
                    size={mobile?28:26}
                />

                <span>{item.label}</span>
            </Link>
        );
    }

    return (
        <div className={styles.shell}>

            {/* Desktop sidebar */}

            <aside className={styles.sidebar}>

                <Link
                    href="/dashboard"
                    className={styles.logo}
                    aria-label="Andra home"
                >
                    <AndraLogo
                        width={125}
                        colour="var(--colour-lime)"
                    />
                </Link>

                <nav
                    className={styles.navigation}
                    aria-label="Main navigation"
                >
                    {primaryNavigation.map(
                        item=>navigationLink(item)
                    )}

                    <div className={styles.divider}/>

                    {secondaryNavigation.map(
                        item=>navigationLink(item)
                    )}
                </nav>

                <div className={styles.sidebarBottom}>
                    {navigationLink(settingsNavigation)}
                </div>

            </aside>

            {/* Mobile header */}

            <header className={styles.mobileHeader}>
                <Link
                    href="/dashboard"
                    aria-label="Andra home"
                >
                    <AndraLogo
                        width={94}
                        colour="var(--colour-lime)"
                    />
                </Link>
            </header>

            {/* Page content */}

            <main className={styles.content}>
                {children}
            </main>

            {/* Mobile bottom navigation */}

            <nav
                className={styles.mobileNavigation}
                aria-label="Mobile navigation"
            >
                {[
                    ...primaryNavigation,
                    settingsNavigation,
                ].map(item=>navigationLink(item,true))}
            </nav>

        </div>
    );
}
