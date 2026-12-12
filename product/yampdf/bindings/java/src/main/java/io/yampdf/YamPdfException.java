package io.yampdf;

/** A stable diagnostic returned by the native worker or its transport. */
public final class YamPdfException extends RuntimeException {
    private final String code;
    private final String operation;

    YamPdfException(String code, String operation, String message) {
        super("[" + code + "] " + operation + ": " + message);
        this.code = code;
        this.operation = operation;
    }

    YamPdfException(String code, String operation, String message, Throwable cause) {
        super("[" + code + "] " + operation + ": " + message, cause);
        this.code = code;
        this.operation = operation;
    }

    public String code() { return code; }
    public String operation() { return operation; }
}
