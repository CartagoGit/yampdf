// Package apisnap extracts a deterministic Go API description using only the
// standard library.
package apisnap

import (
	"encoding/json"
	"fmt"
	"go/ast"
	"go/build"
	"go/importer"
	"go/parser"
	"go/token"
	"go/types"
	"io"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
)

// Record describes one exported package-level API item or member.
type Record struct {
	Name       string `json:"name"`
	Signature  string `json:"signature"`
	Deprecated bool   `json:"deprecated"`
}

// Snapshot parses and type-checks dir for importPath, then returns its
// exported declarations and members in stable name order. Build constraints
// follow the current Go toolchain's GOOS/GOARCH.
func Snapshot(dir, importPath string) ([]Record, error) {
	if importPath == "" {
		return nil, fmt.Errorf("import path is required")
	}
	absolute, err := filepath.Abs(dir)
	if err != nil {
		return nil, err
	}
	ctx := build.Default
	pkgInfo, err := ctx.ImportDir(absolute, 0)
	if err != nil {
		return nil, fmt.Errorf("select Go files: %w", err)
	}
	if len(pkgInfo.CgoFiles) != 0 {
		return nil, fmt.Errorf("cgo package is not supported")
	}

	fset := token.NewFileSet()
	files := make([]*ast.File, 0, len(pkgInfo.GoFiles))
	deprecation := make(map[string]bool)
	for _, name := range pkgInfo.GoFiles {
		file, err := parser.ParseFile(fset, filepath.Join(absolute, name), nil, parser.ParseComments|parser.AllErrors)
		if err != nil {
			return nil, fmt.Errorf("parse %s: %w", name, err)
		}
		files = append(files, file)
		collectDeprecations(file, deprecation)
	}
	if len(files) == 0 {
		return nil, fmt.Errorf("package has no Go source files")
	}

	pkg, err := (&types.Config{Importer: importer.Default()}).Check(importPath, fset, files, nil)
	if err != nil {
		return nil, fmt.Errorf("type-check package: %w", err)
	}
	qualifier := func(pkg *types.Package) string {
		if pkg.Path() == importPath {
			return ""
		}
		return pkg.Path()
	}

	records := make([]Record, 0)
	for _, name := range pkg.Scope().Names() {
		if !ast.IsExported(name) {
			continue
		}
		object := pkg.Scope().Lookup(name)
		switch object := object.(type) {
		case *types.Const:
			signature := "const " + name + " " + types.TypeString(object.Type(), qualifier) + " = " + object.Val().ExactString()
			records = append(records, Record{Name: name, Signature: signature, Deprecated: deprecation[name]})
		case *types.Var:
			records = append(records, Record{Name: name, Signature: "var " + name + " " + types.TypeString(object.Type(), qualifier), Deprecated: deprecation[name]})
		case *types.Func:
			records = append(records, Record{Name: name, Signature: "func " + name + " " + signatureString(object.Type().(*types.Signature), qualifier), Deprecated: deprecation[name]})
		case *types.TypeName:
			records = append(records, Record{Name: name, Signature: typeSignature(object, qualifier), Deprecated: deprecation[name]})
			if named, ok := types.Unalias(object.Type()).(*types.Named); ok {
				records = appendNamedFields(records, name, named, qualifier, deprecation)
				records = appendNamedMethods(records, name, named, qualifier, deprecation)
				if iface, ok := named.Underlying().(*types.Interface); ok {
					records = appendInterfaceMethods(records, name, named.Obj().Name(), iface.Complete(), qualifier, deprecation)
				}
			}
		}
	}
	sort.Slice(records, func(i, j int) bool {
		if records[i].Name != records[j].Name {
			return records[i].Name < records[j].Name
		}
		return records[i].Signature < records[j].Signature
	})
	for i := 1; i < len(records); i++ {
		if records[i-1].Name == records[i].Name {
			if records[i-1].Signature != records[i].Signature || records[i-1].Deprecated != records[i].Deprecated {
				return nil, fmt.Errorf("ambiguous exported API name %q across selected Go files", records[i].Name)
			}
			records = append(records[:i], records[i+1:]...)
			i--
		}
	}
	return records, nil
}

func typeSignature(object *types.TypeName, qualifier types.Qualifier) string {
	if object.IsAlias() {
		return "type " + object.Name() + " = " + types.TypeString(object.Type(), qualifier)
	}
	named, ok := object.Type().(*types.Named)
	if !ok {
		return "type " + object.Name() + " " + types.TypeString(object.Type(), qualifier)
	}
	underlying := named.Underlying()
	name := object.Name() + typeParametersSignature(named.TypeParams(), qualifier)
	switch underlying.(type) {
	case *types.Struct:
		return "type " + name + " struct"
	case *types.Interface:
		return "type " + name + " interface"
	default:
		return "type " + name + " " + types.TypeString(underlying, qualifier)
	}
}

func typeParametersSignature(parameters *types.TypeParamList, qualifier types.Qualifier) string {
	if parameters == nil || parameters.Len() == 0 {
		return ""
	}
	values := make([]string, parameters.Len())
	for i := range values {
		parameter := parameters.At(i)
		values[i] = parameter.Obj().Name() + " " + types.TypeString(parameter.Constraint(), qualifier)
	}
	return "[" + strings.Join(values, ", ") + "]"
}

func signatureString(signature *types.Signature, qualifier types.Qualifier) string {
	var output strings.Builder
	output.WriteString("func")
	output.WriteString(typeParametersSignature(signature.TypeParams(), qualifier))
	parameters := make([]string, signature.Params().Len())
	for i := range parameters {
		parameterType := signature.Params().At(i).Type()
		if signature.Variadic() && i == len(parameters)-1 {
			if slice, ok := parameterType.(*types.Slice); ok {
				parameters[i] = "..." + types.TypeString(slice.Elem(), qualifier)
				continue
			}
		}
		parameters[i] = types.TypeString(parameterType, qualifier)
	}
	output.WriteString("(" + strings.Join(parameters, ", ") + ")")
	results := make([]string, signature.Results().Len())
	for i := range results {
		results[i] = types.TypeString(signature.Results().At(i).Type(), qualifier)
	}
	switch len(results) {
	case 0:
	case 1:
		output.WriteString(" " + results[0])
	default:
		output.WriteString(" (" + strings.Join(results, ", ") + ")")
	}
	return output.String()
}

func appendNamedFields(records []Record, typeName string, named *types.Named, qualifier types.Qualifier, deprecation map[string]bool) []Record {
	structure, ok := named.Underlying().(*types.Struct)
	if !ok {
		return records
	}
	for i := 0; i < structure.NumFields(); i++ {
		field := structure.Field(i)
		if !field.Exported() {
			continue
		}
		signature := field.Name() + " " + types.TypeString(field.Type(), qualifier)
		if field.Embedded() {
			signature = "embedded " + signature
		}
		if tag := structure.Tag(i); tag != "" {
			signature += " " + strconv.Quote(tag)
		}
		name := typeName + "." + field.Name()
		deprecated := deprecation[name] || deprecation[named.Obj().Name()+"."+field.Name()]
		records = append(records, Record{Name: name, Signature: signature, Deprecated: deprecated})
	}
	return records
}

func appendNamedMethods(records []Record, typeName string, named *types.Named, qualifier types.Qualifier, deprecation map[string]bool) []Record {
	seen := make(map[string]bool)
	for _, receiver := range []types.Type{named, types.NewPointer(named)} {
		methodSet := types.NewMethodSet(receiver)
		for i := 0; i < methodSet.Len(); i++ {
			method := methodSet.At(i).Obj()
			if !method.Exported() || seen[method.Name()] {
				continue
			}
			seen[method.Name()] = true
			name := typeName + "." + method.Name()
			signature := signatureString(method.Type().(*types.Signature), qualifier)
			if methodSignature, ok := method.Type().(*types.Signature); ok && methodSignature.Recv() != nil {
				signature = "method " + types.TypeString(methodSignature.Recv().Type(), qualifier) + " " + signature
			}
			deprecated := deprecation[name] || deprecation[named.Obj().Name()+"."+method.Name()]
			records = append(records, Record{Name: name, Signature: signature, Deprecated: deprecated})
		}
	}
	return records
}

func appendInterfaceMethods(records []Record, typeName, sourceTypeName string, iface *types.Interface, qualifier types.Qualifier, deprecation map[string]bool) []Record {
	for i := 0; i < iface.NumMethods(); i++ {
		method := iface.Method(i)
		if !method.Exported() {
			continue
		}
		name := typeName + "." + method.Name()
		deprecated := deprecation[name] || deprecation[sourceTypeName+"."+method.Name()]
		records = append(records, Record{Name: name, Signature: signatureString(method.Type().(*types.Signature), qualifier), Deprecated: deprecated})
	}
	return records
}

func collectDeprecations(file *ast.File, output map[string]bool) {
	mark := func(name string, group *ast.CommentGroup) {
		if group == nil {
			return
		}
		for _, paragraph := range strings.Split(group.Text(), "\n\n") {
			if strings.HasPrefix(strings.TrimSpace(paragraph), "Deprecated:") {
				output[name] = true
				return
			}
		}
	}
	for _, declaration := range file.Decls {
		switch declaration := declaration.(type) {
		case *ast.FuncDecl:
			if declaration.Name.IsExported() {
				name := declaration.Name.Name
				if declaration.Recv != nil && len(declaration.Recv.List) > 0 {
					name = receiverName(declaration.Recv.List[0].Type) + "." + name
				}
				mark(name, declaration.Doc)
			}
		case *ast.GenDecl:
			for _, spec := range declaration.Specs {
				switch spec := spec.(type) {
				case *ast.TypeSpec:
					if spec.Name.IsExported() {
						mark(spec.Name.Name, declaration.Doc)
						mark(spec.Name.Name, spec.Doc)
					}
					if structure, ok := spec.Type.(*ast.StructType); ok {
						for _, field := range structure.Fields.List {
							for _, fieldName := range field.Names {
								if fieldName.IsExported() {
									group := field.Doc
									if group == nil {
										group = field.Comment
									}
									mark(spec.Name.Name+"."+fieldName.Name, group)
								}
							}
						}
					}
					if iface, ok := spec.Type.(*ast.InterfaceType); ok {
						for _, method := range iface.Methods.List {
							for _, methodName := range method.Names {
								if methodName.IsExported() {
									group := method.Doc
									if group == nil {
										group = method.Comment
									}
									mark(spec.Name.Name+"."+methodName.Name, group)
								}
							}
						}
					}
				case *ast.ValueSpec:
					for _, valueName := range spec.Names {
						if valueName.IsExported() {
							mark(valueName.Name, declaration.Doc)
							mark(valueName.Name, spec.Doc)
						}
					}
				}
			}
		}
	}
}

func receiverName(expression ast.Expr) string {
	switch expression := expression.(type) {
	case *ast.Ident:
		return expression.Name
	case *ast.StarExpr:
		return receiverName(expression.X)
	case *ast.IndexExpr:
		return receiverName(expression.X)
	case *ast.IndexListExpr:
		return receiverName(expression.X)
	case *ast.SelectorExpr:
		return expression.Sel.Name
	default:
		return ""
	}
}

// Write encodes records as deterministic, indented JSON with one trailing
// newline.
func Write(output io.Writer, records []Record) error {
	encoder := json.NewEncoder(output)
	encoder.SetIndent("", "  ")
	return encoder.Encode(records)
}
