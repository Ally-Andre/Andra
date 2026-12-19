import AndraIcon, {
    type AndraIconName,
} from "@/components/icons/AndraIcon";

import AndraLogo from "@/components/layout/AndraLogo";

const icons: AndraIconName[]=[
    "home",
    "calendar",
    "andre",
    "progress",
    "race-pace",
    "recovery",
    "running",
    "settings",
];

export default function Home() {
    return (
        <main
            style={{
                minHeight: "100dvh",
                background: "#302456",
                color: "#F7F5EE",
                padding: "40px 20px",
                textAlign: "center",
            }}
        >
            <AndraLogo width={200} colour="#C9F34B" />

            <h1>Meet Andra.</h1>
            <p>Train. Adapt. Evolve.</p>

            <div
                style={{
                    display: "grid",
                    gridTemplateColumns:
                        "repeat(auto-fit, minmax(110px, 1fr))",
                    gap: "16px",
                    maxWidth: "650px",
                    margin: "40px auto",
                }}
            >
                {icons.map((name) => (
                    <div
                        key={name}
                        style={{
                            padding: "24px 12px",
                            borderRadius: "20px",
                            background: "#403467",
                        }}
                    >
                        <AndraIcon
                            name={name}
                            size={48}
                            colour={
                                name === "andre"
                                    ? "#F3A9C7"
                                    : "#C9F34B"
                            }
                        />
                        <p>{name}</p>
                    </div>
                ))}
            </div>
        </main>
    );
}
