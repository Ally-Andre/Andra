import type{ CSSProperties } from "react";

export type AndraIconName=
    |"home"
    |"calendar"
    |"andre"
    |"progress"
    |"race-pace"
    |"recovery"
    |"running"
    |"settings";

interface AndraIconProps{
    name:AndraIconName;
    size?:number;
    colour?:string;
    className?:string;
    label?:string;
}

export default function AndraIcon({
    name,
    size=24,
    colour="currentColor",
    className,
    label,
}:AndraIconProps){
    const url=`url("/icons/${name}.svg")`;
    const style:CSSProperties={
        display:"inline-block",
        width:size,
        height:size,
        flexShrink:0,
        backgroundColor:colour,
        maskImage:url,
        maskSize:"contain",
        maskRepeat:"no-repeat",
        maskPosition:"center",
        WebkitMaskImage:url,
        WebkitMaskSize:"contain",
        WebkitMaskRepeat:"no-repeat",
        WebkitMaskPosition:"center",
    };
    return (
        <span
            className={className}
            style={style}
            role={label ? "img":undefined}
            aria-label={label}
            aria-hidden={label ? undefined:true}
        />
    );
}
