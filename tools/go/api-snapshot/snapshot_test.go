package apisnap

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

const fixtureImport = "example.test/fixture"

func writeFixture(t *testing.T, dir, source string) {
	t.Helper()
	if err := os.WriteFile(filepath.Join(dir, "api.go"), []byte(source), 0o600); err != nil {
		t.Fatal(err)
	}
}

const fixtureV1 = `package fixture

import "context"

// Config contains options.
type Config struct {
	// Deprecated: use DisplayName instead.
	Name string
	private int
}

type ConfigAlias = Config

// Client executes jobs.
type Client struct{}
type ClientAlias = Client

// Open creates a client.
func Open(config Config) *Client { return &Client{} }

// Render renders bytes.
func (c *Client) Render(ctx context.Context, input []byte) (int, error) {
	return len(input), nil
}

// Old is kept for compatibility.
//
// Deprecated: use Render instead.
func (c *Client) Old() {}

// Legacy is retained for compatibility.
//
// Deprecated: use Open instead.
func Legacy() {}
`

func TestCommentBodyAndPrivateChangesDoNotChangeSnapshot(t *testing.T) {
	dir := t.TempDir()
	writeFixture(t, dir, fixtureV1)
	first, err := Snapshot(dir, fixtureImport)
	if err != nil {
		t.Fatal(err)
	}
	changed := strings.Replace(fixtureV1, "// Deprecated: use DisplayName instead.", "// Deprecated: use DisplayName instead.\n\t// More prose.", 1)
	changed = strings.Replace(changed, "ctx context.Context, input []byte", "requestContext context.Context, pdfData []byte", 1)
	changed = strings.Replace(changed, "return len(input), nil", "n := len(pdfData)\n\treturn n, nil", 1)
	changed = strings.Replace(changed, "// Open creates a client.", "// Open creates a configured client with a new implementation.", 1)
	changed = strings.Replace(changed, "private int", "private string", 1)
	changed += "\ntype internalDetail struct { hidden bool }\nfunc internalHelper(value int) string { return \"\" }\nfunc (c *Client) hidden() {}\n"
	writeFixture(t, dir, changed)
	second, err := Snapshot(dir, fixtureImport)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(first, second) {
		t.Fatalf("comment/body-only changes altered API:\nfirst: %#v\nsecond: %#v", first, second)
	}
	encodedFirst, _ := json.Marshal(first)
	encodedSecond, _ := json.Marshal(second)
	if string(encodedFirst) != string(encodedSecond) {
		t.Fatal("equivalent snapshots did not encode identically")
	}
}

func TestExportedTypeAndSignatureChangesChangeSnapshot(t *testing.T) {
	dir := t.TempDir()
	writeFixture(t, dir, fixtureV1)
	first, err := Snapshot(dir, fixtureImport)
	if err != nil {
		t.Fatal(err)
	}
	changed := strings.Replace(fixtureV1, "Name string", "Name int", 1)
	changed = strings.Replace(changed, "input []byte", "input string", 1)
	writeFixture(t, dir, changed)
	second, err := Snapshot(dir, fixtureImport)
	if err != nil {
		t.Fatal(err)
	}
	if reflect.DeepEqual(first, second) {
		t.Fatal("exported field and method signature changes did not alter API")
	}
	if !isSorted(second) {
		t.Fatal("snapshot records are not sorted by name and signature")
	}
}

func TestDeprecationMarkerIsRecorded(t *testing.T) {
	dir := t.TempDir()
	writeFixture(t, dir, fixtureV1)
	records, err := Snapshot(dir, fixtureImport)
	if err != nil {
		t.Fatal(err)
	}
	deprecated := make(map[string]bool)
	for _, record := range records {
		deprecated[record.Name] = record.Deprecated
	}
	for _, name := range []string{"Config.Name", "ConfigAlias.Name", "Client.Old", "ClientAlias.Old", "Legacy"} {
		if !deprecated[name] {
			t.Fatalf("Deprecated comment was not reflected for %s", name)
		}
	}
}

func TestAliasesExposeTheirExportedMembers(t *testing.T) {
	dir := t.TempDir()
	writeFixture(t, dir, fixtureV1)
	records, err := Snapshot(dir, fixtureImport)
	if err != nil {
		t.Fatal(err)
	}
	for _, record := range records {
		if record.Name == "ConfigAlias.Name" && record.Signature == "Name string" {
			return
		}
	}
	t.Fatalf("alias member missing from snapshot: %#v", records)
}

func isSorted(records []Record) bool {
	for i := 1; i < len(records); i++ {
		if records[i-1].Name > records[i].Name {
			return false
		}
		if records[i-1].Name == records[i].Name && records[i-1].Signature > records[i].Signature {
			return false
		}
	}
	return true
}
