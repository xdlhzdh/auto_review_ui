export interface ErrorProps {
    errorCode: number | string;
    errorMessage: string;
}

export async function getErrorProps(response: Response): Promise<ErrorProps> {
    let errorMsg = '';
    try {
        const data = await response.json();
        errorMsg = data?.error || '';
    } catch (e) {
        errorMsg = 'Unknown error';
    }
    return { errorCode: response.status, errorMessage: errorMsg };
}


export function ErrorPage({ errorCode, errorMessage }: ErrorProps) {
    return (
        <div
            style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                height: "100vh",
                background: "#fff",
                color: "#000",
                fontFamily:
                    "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
            }}
        >
            <div style={{ display: "flex", alignItems: "center", fontSize: "14px" }}>
                <div
                    style={{
                        fontSize: "20px",
                        fontWeight: 500,
                        paddingRight: "16px",
                        marginRight: "16px",
                        borderRight: "1px solid rgba(0,0,0,0.3)",
                    }}
                >
                    {errorCode}
                </div>
                <div>{errorMessage}</div>
            </div>
        </div>
    );
}
