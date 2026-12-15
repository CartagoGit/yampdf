using System.Reflection;
using System.Runtime.CompilerServices;
using System.Text.Json;

if (args.Length != 1) throw new ArgumentException("usage: ApiSnapshot <assembly>");
var assembly = Assembly.LoadFrom(Path.GetFullPath(args[0]));
var nullable = new NullabilityInfoContext();
var entries = new List<Entry>();
foreach (var type in assembly.GetExportedTypes().OrderBy(TypeName, StringComparer.Ordinal))
{
    var obsoleteType = IsObsolete(type);
    var typeKind = type.IsInterface ? "interface" : type.IsEnum ? "enum" : type.IsValueType ? "struct" : "class";
    var baseTypes = type.GetInterfaces().Select(each => Format(each))
        .OrderBy(each => each, StringComparer.Ordinal).ToList();
    if (type.BaseType is { } baseType && baseType != typeof(object) && baseType != typeof(ValueType))
        baseTypes.Insert(0, Format(baseType));
    var inheritance = baseTypes.Count == 0 ? "" : $" : {string.Join(", ", baseTypes)}";
    var modifiers = !type.IsClass || type.BaseType == typeof(MulticastDelegate) ? ""
        : type.IsAbstract && type.IsSealed ? "static "
        : type.IsAbstract ? "abstract "
        : type.IsSealed ? "sealed " : "";
    var typeSig = $"{modifiers}{typeKind} {TypeName(type)}{TypeGenericParameters(type)}{inheritance}"
        + Constraints(type.IsGenericTypeDefinition ? type.GetGenericArguments() : []);
    if (type.BaseType == typeof(MulticastDelegate))
    {
        var invoke = type.GetMethod("Invoke")!;
        typeSig = $"delegate {Format(invoke.ReturnType, nullable.Create(invoke.ReturnParameter))} "
            + $"{TypeName(type)}{TypeGenericParameters(type)}({Parameters(invoke.GetParameters())})"
            + Constraints(type.IsGenericTypeDefinition ? type.GetGenericArguments() : []);
    }
    entries.Add(new($"type:{TypeName(type)}", typeSig, obsoleteType));

    foreach (var ctor in type.GetConstructors(BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.DeclaredOnly)
                 .Where(IsVisible))
        entries.Add(new($"constructor:{TypeName(type)}{ParameterKey(ctor.GetParameters())}",
            $"{Visibility(ctor)} {TypeName(type)}({Parameters(ctor.GetParameters())})", IsObsolete(ctor)));

    foreach (var property in type.GetProperties(BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly))
    {
        var getter = property.GetMethod;
        var setter = property.SetMethod;
        if (!IsVisible(getter) && !IsVisible(setter)) continue;
        var accessor = IsVisible(getter) ? getter! : setter!;
        var isStatic = accessor.IsStatic ? "static " : "";
        var accessors = new List<string>();
        var nullability = nullable.Create(property);
        if (IsVisible(getter)) accessors.Add($"{Visibility(getter!)} get {Format(property.PropertyType, nullability)};");
        if (IsVisible(setter))
        {
            var setKind = setter!.ReturnParameter.GetRequiredCustomModifiers().Contains(typeof(IsExternalInit)) ? "init" : "set";
            accessors.Add($"{Visibility(setter!)} {setKind} {Format(property.PropertyType, nullability, write: true)};");
        }
        var index = property.GetIndexParameters();
        var indexer = index.Length == 0 ? "" : $"[{Parameters(index)}]";
        entries.Add(new($"property:{TypeName(type)}.{property.Name}{ParameterKey(index)}",
            $"{isStatic}{property.Name}{indexer} {{ {string.Join(" ", accessors)} }}", IsObsolete(property)));
    }

    foreach (var member in type.GetEvents(BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly))
    {
        var accessor = member.AddMethod;
        if (!IsVisible(accessor) || member.EventHandlerType is not { } handler) continue;
        var isStatic = accessor!.IsStatic ? "static " : "";
        entries.Add(new($"event:{TypeName(type)}.{member.Name}",
            $"{Visibility(accessor)} {isStatic}event {Format(handler, nullable.Create(member))} {member.Name}", IsObsolete(member)));
    }

    foreach (var field in type.GetFields(BindingFlags.Public | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly)
                 .Where(f => !f.IsSpecialName && !f.IsDefined(typeof(CompilerGeneratedAttribute), false)))
    {
        var flags = field.IsLiteral ? "const " : field.IsStatic ? "static " : "";
        if (field.IsInitOnly && !field.IsLiteral) flags += "readonly ";
        var value = field.IsLiteral ? $" = {Constant(field.GetRawConstantValue())}" : "";
        entries.Add(new($"field:{TypeName(type)}.{field.Name}",
            $"public {flags}{Format(field.FieldType, nullable.Create(field))} {field.Name}{value}", IsObsolete(field)));
    }

    foreach (var method in type.GetMethods(BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly)
                 .Where(m => IsVisible(m) && (!m.IsSpecialName || m.Name.StartsWith("op_", StringComparison.Ordinal))
                      && !m.IsDefined(typeof(CompilerGeneratedAttribute), false)))
    {
        var flags = method.IsStatic ? "static " : "";
        if (method.IsAbstract) flags += "abstract ";
        else if (method.IsVirtual && !method.IsFinal) flags += "virtual ";
        if (method.ReturnType.IsByRef) flags += "ref ";
        var generic = GenericParameters(method);
        var parameters = method.GetParameters();
        var result = Format(method.ReturnType, nullable.Create(method.ReturnParameter));
        var symbol = $"method:{TypeName(type)}.{method.Name}{generic}{ParameterKey(parameters)}";
        var constraints = Constraints(method.IsGenericMethodDefinition ? method.GetGenericArguments() : []);
        entries.Add(new(symbol,
            $"{Visibility(method)} {flags}{result} {method.Name}{generic}({Parameters(parameters)}){constraints}", IsObsolete(method)));
    }
}
var output = entries.OrderBy(e => e.Name, StringComparer.Ordinal).ThenBy(e => e.Signature, StringComparer.Ordinal).ToArray();
Console.WriteLine(JsonSerializer.Serialize(output, new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true }));

string Parameters(ParameterInfo[] parameters) => string.Join(", ", parameters.Select(p => {
    var prefix = p.IsOut ? "out " : p.ParameterType.IsByRef ? (p.IsIn ? "in " : "ref ") : "";
    var type = p.ParameterType.IsByRef ? p.ParameterType.GetElementType()! : p.ParameterType;
    var formatted = Format(type, nullable.Create(p), write: !p.IsOut);
    var defaultValue = p.IsOptional ? $" = {Default(p)}" : "";
    return $"{prefix}{formatted} {p.Name}{defaultValue}";
}));

string ParameterKey(ParameterInfo[] parameters) =>
    "(" + string.Join(", ", parameters.Select(p => Format(p.ParameterType) + (p.ParameterType.IsByRef ? "&" : ""))) + ")";

string Format(Type type, NullabilityInfo? info = null, bool write = false)
{
    if (type.IsByRef) type = type.GetElementType()!;
    var state = write ? info?.WriteState : info?.ReadState;
    var suffix = !type.IsValueType && state == NullabilityState.Nullable ? "?" : "";
    if (type.IsArray)
        return $"{Format(type.GetElementType()!, info?.ElementType, write)}[{new string(',', type.GetArrayRank() - 1)}]{suffix}";
    var nullableValue = Nullable.GetUnderlyingType(type);
    if (nullableValue is not null) return Format(nullableValue, info?.GenericTypeArguments.FirstOrDefault(), write) + "?";
    if (!type.IsGenericType) return TypeName(type) + suffix;
    var arguments = type.GetGenericArguments()
        .Select((argument, index) => Format(argument, info?.GenericTypeArguments.ElementAtOrDefault(index), write));
    return $"{TypeName(type.GetGenericTypeDefinition())}<{string.Join(", ", arguments)}>{suffix}";
}

string Constraints(Type[] parameters)
{
    var clauses = new List<string>();
    foreach (var parameter in parameters)
    {
        var flags = parameter.GenericParameterAttributes;
        var valueType = flags.HasFlag(GenericParameterAttributes.NotNullableValueTypeConstraint);
        var items = new List<string>();
        if (valueType) items.Add("struct");
        else if (flags.HasFlag(GenericParameterAttributes.ReferenceTypeConstraint)) items.Add("class");
        items.AddRange(parameter.GetGenericParameterConstraints()
            .Where(item => !valueType || item != typeof(ValueType))
            .Select(item => Format(item)).OrderBy(item => item, StringComparer.Ordinal));
        if (!valueType && flags.HasFlag(GenericParameterAttributes.DefaultConstructorConstraint)) items.Add("new()");
        if (items.Count > 0) clauses.Add($"where {parameter.Name} : {string.Join(", ", items)}");
    }
    return clauses.Count == 0 ? "" : " " + string.Join(" ", clauses);
}

static bool IsVisible(MethodBase? method) =>
    method is { IsPublic: true } or { IsFamily: true } or { IsFamilyOrAssembly: true };

static string Visibility(MethodBase method) => method.IsPublic ? "public"
    : method.IsFamilyOrAssembly ? "protected internal" : "protected";

static string TypeName(Type type)
{
    if (type.IsGenericParameter) return type.Name;
    return string.Join(".", (type.FullName ?? type.Name).Split('+').Select(segment => segment.Split('`')[0]));
}
static string GenericParameters(MethodBase m) => m.IsGenericMethodDefinition ? "<" + string.Join(", ", m.GetGenericArguments().Select(t => t.Name)) + ">" : "";
static string TypeGenericParameters(Type t) => t.IsGenericTypeDefinition ? "<" + string.Join(", ", t.GetGenericArguments().Select(x => x.Name)) + ">" : "";
static string Default(ParameterInfo p)
{
    if (p.DefaultValue is null) return p.ParameterType.IsValueType ? "default" : "null";
    if (p.DefaultValue == DBNull.Value || p.DefaultValue == Missing.Value) return "default";
    return Constant(p.DefaultValue);
}

static string Constant(object? value) => value switch
{
    null => "null",
    string text => JsonSerializer.Serialize(text),
    char character => JsonSerializer.Serialize(character.ToString()),
    bool flag => flag ? "true" : "false",
    _ => Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture) ?? "null",
};
static bool IsObsolete(MemberInfo m) => m.CustomAttributes.Any(a => a.AttributeType == typeof(ObsoleteAttribute));
record Entry(string Name, string Signature, bool Deprecated);
