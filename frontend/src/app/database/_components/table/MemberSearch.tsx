import { Button, TextInput } from "@mantine/core";

export function MemberSearch({
  search,
  onSearch,
}: {
  search: string;
  onSearch: (value: string) => void;
}) {
  const hasSearch = search !== "";

  return (
    <TextInput
      label="Search members"
      placeholder="Name, email, Discord, Instagram, LinkedIn, or ID"
      type="search"
      size="sm"
      maw={280}
      value={search}
      onChange={(event) => {
        onSearch(event.currentTarget.value);
      }}
      mb="md"
      {...(hasSearch && {
        rightSectionWidth: 70,
        rightSection: (
          <Button
            variant="subtle"
            size="compact-xs"
            onClick={() => {
              onSearch("");
            }}
          >
            Clear
          </Button>
        ),
      })}
    />
  );
}
