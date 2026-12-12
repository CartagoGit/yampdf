package io.yampdf;

/** A stable diagnostic returned by the native worker or its transport. */
public final class YamPdfException extends RuntimeException {
    /** The machine-readable diagnostic code. */
    private final String code;
    /** The operation that produced the diagnostic. */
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

    /**
     * Returns the machine-readable diagnostic code.
     * @return diagnostic code from the worker or transport
     */
    public String code() { return code; }

    /**
     * Returns the operation associated with this diagnostic.
     * @return operation name
     */
    public String operation() { return operation; }
}
