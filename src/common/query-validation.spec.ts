import { ValidationError } from 'class-validator';
import { toParameterErrors } from './query-validation';

function validationError(
  property: string,
  constraints: Record<string, string>,
): ValidationError {
  return Object.assign(new ValidationError(), { property, constraints });
}

describe('toParameterErrors', () => {
  it('names an unknown parameter in its own message', () => {
    expect(
      toParameterErrors([
        validationError('x', {
          whitelistValidation: 'property x should not exist',
        }),
      ]),
    ).toEqual([
      { parameter: 'x', message: "x isn't a parameter of this endpoint." },
    ]);
  });

  it('keeps the message of any other rule, one entry per broken rule', () => {
    expect(
      toParameterErrors([
        validationError('limit', {
          isInt: 'limit must be an integer number',
          max: 'limit must not be greater than 100',
        }),
      ]),
    ).toEqual([
      { parameter: 'limit', message: 'limit must be an integer number' },
      { parameter: 'limit', message: 'limit must not be greater than 100' },
    ]);
  });
});
