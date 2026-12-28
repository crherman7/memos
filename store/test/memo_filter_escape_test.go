package test

import (
	"testing"

	"github.com/stretchr/testify/require"
)

// The editor stores punctuation with CommonMark backslash escapes, so text
// matching must find what a memo shows as well as what it stores.
func TestMemoFilterContentMatchesEscapedText(t *testing.T) {
	t.Parallel()
	tc := NewMemoFilterTestContext(t)
	defer tc.Close()

	tc.CreateMemo(NewMemoBuilder("memo-urgent", tc.User.ID).Content("Call the dentist \\[urgent\\] before Friday\n"))
	tc.CreateMemo(NewMemoBuilder("memo-ticket", tc.User.ID).Content("ticket \\[ABC-12\\]\n"))
	tc.CreateMemo(NewMemoBuilder("memo-tag", tc.User.ID).Content("x \\<div>\n"))
	tc.CreateMemo(NewMemoBuilder("memo-tilde", tc.User.ID).Content("about \\~5 min\n"))
	tc.CreateMemo(NewMemoBuilder("memo-star", tc.User.ID).Content("\\*x\\*\n"))
	// Shows "a \[b": an escaped backslash followed by an escaped bracket.
	tc.CreateMemo(NewMemoBuilder("memo-backslash", tc.User.ID).Content(`a \\\[b`))
	// Shows "p \[q": an escaped backslash followed by a bare bracket.
	tc.CreateMemo(NewMemoBuilder("memo-pair", tc.User.ID).Content(`p \\[q`))
	// A backslash before a letter or digit is shown.
	tc.CreateMemo(NewMemoBuilder("memo-path", tc.User.ID).Content(`C:\new\1 \[x\]`))
	tc.CreateMemo(NewMemoBuilder("memo-code", tc.User.ID).Content("`\\[0-9\\]`\n"))
	tc.CreateMemo(NewMemoBuilder("memo-like", tc.User.ID).Content("100\\_% \\[done\\]"))

	for _, test := range []struct {
		filter string
		want   []string
	}{
		{`content.contains("[urgent]")`, []string{"memo-urgent"}},
		{`content.contains("urgent]")`, []string{"memo-urgent"}},
		{`content.contains("dentist [")`, []string{"memo-urgent"}},
		{`content.contains("Dentist [URGENT] before")`, []string{"memo-urgent"}},
		{`content.contains("[ABC-12]")`, []string{"memo-ticket"}},
		{`content.contains("x <div>")`, []string{"memo-tag"}},
		{`content.contains("about ~5")`, []string{"memo-tilde"}},
		{`content.contains("*x*")`, []string{"memo-star"}},
		{`content.contains("a \\[b")`, []string{"memo-backslash"}},
		{`content.contains("a [b")`, nil},
		{`content.contains("p \\[q")`, []string{"memo-pair"}},
		{`content.contains("p [q")`, nil},
		{`content.contains("C:\\new\\1 [x]")`, []string{"memo-path"}},
		{`content.contains("C:new")`, nil},
		// Text that matches the stored Markdown still matches.
		{`content.contains("urgent")`, []string{"memo-urgent"}},
		{`content.contains("[urgent")`, []string{"memo-urgent"}},
		{`content.contains("~5 min")`, []string{"memo-tilde"}},
		{`content.contains("\\[urgent\\]")`, []string{"memo-urgent"}},
		{`content.contains("\\[0-9\\]")`, []string{"memo-code"}},
		// LIKE wildcards stay literal.
		{`content.contains("100_% [done]")`, []string{"memo-like"}},
		{`content.contains("[%]")`, nil},
		{`content.contains("[_rgent]")`, nil},
		{`content.startsWith("ticket [abc")`, []string{"memo-ticket"}},
		{`content.endsWith("[ABC-12]")`, []string{"memo-ticket"}},
		{`content.endsWith("[abc-12]\n")`, []string{"memo-ticket"}},
		{`content.startsWith("[urgent]")`, nil},
		{`content.endsWith("[urgent]")`, nil},
	} {
		require.ElementsMatch(t, test.want, uids(tc.ListWithFilter(test.filter)), test.filter)
	}

	negated := uids(tc.ListWithFilter(`!content.contains("[urgent]")`))
	require.NotContains(t, negated, "memo-urgent")
	require.Len(t, negated, 9)
}
