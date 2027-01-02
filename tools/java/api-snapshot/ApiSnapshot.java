import java.io.IOException;
import java.lang.reflect.AnnotatedElement;
import java.lang.reflect.Executable;
import java.lang.reflect.Modifier;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;
import tools.jackson.core.JsonGenerator;
import tools.jackson.core.ObjectWriteContext;
import tools.jackson.core.json.JsonFactory;

/** Records the public API from the installed Java SDK's compiled classes. */
public final class ApiSnapshot {
    private static final String SDK_PACKAGE = "io.yampdf";

    private record Symbol(String name, String signature, boolean deprecated) {
        Symbol(String name, String signature, AnnotatedElement element) {
            this(name, signature, element.isAnnotationPresent(Deprecated.class));
        }
    }

    public static void main(String[] args) throws IOException, ClassNotFoundException {
        if (args.length != 1) throw new IllegalArgumentException("usage: ApiSnapshot <compiled-sdk-directory>");
        Path classes = Path.of(args[0]);
        List<Symbol> symbols = new ArrayList<>();
        try (var files = Files.walk(classes.resolve(SDK_PACKAGE.replace('.', '/')))) {
            for (Path classFile : files.filter(Files::isRegularFile).filter(file -> file.toString().endsWith(".class")).toList()) {
                String binaryName = classes.relativize(classFile).toString().replace('/', '.');
                binaryName = binaryName.substring(0, binaryName.length() - ".class".length());
                Class<?> type = Class.forName(binaryName, false, ApiSnapshot.class.getClassLoader());
                if (isPublicType(type)) collect(type, symbols);
            }
        }
        if (symbols.isEmpty()) throw new IllegalArgumentException("No public SDK classes in " + classes);
        symbols.sort(Comparator.comparing(Symbol::name));
        try (JsonGenerator json = new JsonFactory().createGenerator(ObjectWriteContext.empty(), System.out)) {
            json.writeStartArray();
            for (Symbol symbol : symbols) {
                json.writeStartObject();
                json.writeStringProperty("name", symbol.name());
                json.writeStringProperty("signature", symbol.signature());
                json.writeBooleanProperty("deprecated", symbol.deprecated());
                json.writeEndObject();
            }
            json.writeEndArray();
            json.writeRaw('\n');
        }
    }

    private static boolean isPublicType(Class<?> type) {
        for (Class<?> container = type; container != null; container = container.getEnclosingClass()) {
            if (container.isSynthetic() || !Modifier.isPublic(container.getModifiers())) return false;
        }
        return true;
    }

    private static void collect(Class<?> type, List<Symbol> symbols) {
        String declaredType = type.toGenericString();
        if (type.getGenericSuperclass() != null && type.getGenericSuperclass() != Object.class) {
            declaredType += " extends " + type.getGenericSuperclass().getTypeName();
        }
        if (type.getGenericInterfaces().length > 0) {
            declaredType += (type.isInterface() ? " extends " : " implements ")
                + Arrays.stream(type.getGenericInterfaces()).map(java.lang.reflect.Type::getTypeName).collect(Collectors.joining(", "));
        }
        symbols.add(new Symbol("type:" + type.getName(), declaredType, type));
        for (var constructor : type.getDeclaredConstructors()) {
            if (Modifier.isPublic(constructor.getModifiers()) && !constructor.isSynthetic()) {
                symbols.add(new Symbol("constructor:" + type.getName() + parameters(constructor), constructor.toGenericString(), constructor));
            }
        }
        for (var method : type.getDeclaredMethods()) {
            if (Modifier.isPublic(method.getModifiers()) && !method.isSynthetic() && !method.isBridge()) {
                String name = "method:" + type.getName() + "." + method.getName() + parameters(method);
                symbols.add(new Symbol(name, method.toGenericString(), method));
            }
        }
        for (var field : type.getDeclaredFields()) {
            if (Modifier.isPublic(field.getModifiers()) && !field.isSynthetic()) {
                symbols.add(new Symbol("field:" + type.getName() + "." + field.getName(), field.toGenericString(), field));
            }
        }
    }

    private static String parameters(Executable member) {
        return Arrays.stream(member.getParameterTypes()).map(Class::getTypeName).collect(Collectors.joining(",", "(", ")"));
    }
}
