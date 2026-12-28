export function validateEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? null : (
      "Enter a valid email"
    );
}

export function validateSocialUsername(value: string) {
  return /[\s/@?#]/u.test(value.trim()) ?
      "Please enter a username without a URL, @, or spaces"
    : null;
}

export function validateDiscordId(value: string, username: string) {
  const id = value.trim();

  if (id === "") {
    return username.trim() === "" ?
        null
      : "Discord ID is required with a username";
  }

  return (
      /^\d+$/.test(id) && BigInt(id) > 0n && BigInt(id) <= 18446744073709551615n
    ) ?
      null
    : "Enter a valid Discord ID";
}

export function validateSecondaryEmails(
  emails: string[],
  values: { email: string },
) {
  const seen = new Set([values.email.trim().toLowerCase()]);

  for (const raw of emails) {
    const email = raw.trim().toLowerCase();

    if (email === "") {
      continue;
    }

    if (validateEmail(email) !== null) {
      return `"${raw.trim()}" is not a valid email`;
    }

    if (seen.has(email)) {
      return `"${raw.trim()}" is a duplicate`;
    }

    seen.add(email);
  }

  return null;
}

export function isValidBirthYear(year: number) {
  return (
    Number.isInteger(year) &&
    year >= 1900 &&
    year <= new Date().getUTCFullYear()
  );
}

export function validateBirthYear(value: string) {
  if (value.trim() === "") {
    return null;
  }

  return isValidBirthYear(Number(value)) ? null : "Enter a valid year";
}

export function validateBirthYearFilter(value: string) {
  const stillTyping = /^\d{1,3}$/.test(value);

  return stillTyping ? null : validateBirthYear(value);
}

export function isReversedBirthYearRange(from: string, to: string) {
  const [min, max] = [Number(from), Number(to)];

  return isValidBirthYear(min) && isValidBirthYear(max) && min > max;
}

export function validateJoinedAtInput(value: string) {
  if (value === "") {
    return null;
  }

  const time = new Date(value).getTime();

  if (Number.isNaN(time)) {
    return "Enter a valid date and time";
  }

  return time > Date.now() ? "Joined at must not be in the future" : null;
}

export function validateRequired(label: string) {
  return (value: string) =>
    value.trim() === "" ? `${label} is required` : null;
}
