/**
 * Lightweight, zero-dependency schema validator for runtime validation
 * of HR26-AI-01 domain contracts in proxy-server.
 */

function validateSchema(data, schema, modelName = "Object") {
  const errors = [];

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return {
      valid: false,
      errors: [`${modelName} must be a non-null object`]
    };
  }

  // Check required fields
  if (schema.required && Array.isArray(schema.required)) {
    for (const field of schema.required) {
      if (data[field] === undefined || data[field] === null || data[field] === "") {
        errors.push(`${modelName}.${field} is required`);
      }
    }
  }

  // Check properties
  if (schema.properties) {
    for (const [key, propDef] of Object.entries(schema.properties)) {
      const val = data[key];
      if (val === undefined || val === null) {
        continue; // Optional field omitted, handled by required check if needed
      }

      // Type checks
      if (propDef.type) {
        if (propDef.type === "string" && typeof val !== "string") {
          errors.push(`${modelName}.${key} must be a string (got ${typeof val})`);
        } else if (propDef.type === "number" && typeof val !== "number") {
          errors.push(`${modelName}.${key} must be a number (got ${typeof val})`);
        } else if (propDef.type === "integer" && (!Number.isInteger(val))) {
          errors.push(`${modelName}.${key} must be an integer (got ${val})`);
        } else if (propDef.type === "boolean" && typeof val !== "boolean") {
          errors.push(`${modelName}.${key} must be a boolean (got ${typeof val})`);
        } else if (propDef.type === "array" && !Array.isArray(val)) {
          errors.push(`${modelName}.${key} must be an array (got ${typeof val})`);
        } else if (propDef.type === "object" && (typeof val !== "object" || Array.isArray(val))) {
          errors.push(`${modelName}.${key} must be an object (got ${typeof val})`);
        }
      }

      // Enum check
      if (propDef.enum && Array.isArray(propDef.enum)) {
        if (!propDef.enum.includes(val)) {
          errors.push(`${modelName}.${key} must be one of: [${propDef.enum.join(", ")}] (got '${val}')`);
        }
      }

      // Min/Max for numbers
      if (typeof val === "number") {
        if (propDef.minimum !== undefined && val < propDef.minimum) {
          errors.push(`${modelName}.${key} must be >= ${propDef.minimum} (got ${val})`);
        }
        if (propDef.maximum !== undefined && val > propDef.maximum) {
          errors.push(`${modelName}.${key} must be <= ${propDef.maximum} (got ${val})`);
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

module.exports = {
  validateSchema
};
