import {Document, model, Schema, SchemaTypes} from 'mongoose';
import {Decimal128} from "mongodb";
import {IState} from "@coreModule/database/schemas/state/state";
import {ICountry} from "@coreModule/database/schemas/country/country";
import {ICity} from "@coreModule/database/schemas/city/city";
import {ICurrency} from "@coreModule/database/schemas/currency/currency";
import {IConstructor} from "../constructor/constructor";
import {IUnitType} from "../unitType/unitType";
import {IMedia} from "@coreModule/database/schemas/media/media";
import {normalizeSchemaPermissions} from "@coreModule/database/utilities";
import ownershipPlugin from "@coreModule/database/plugins/ownershipPlugin";
import publicMediaPlugin from "@coreModule/database/plugins/publicMediaPlugin";
import auditPlugin from "@coreModule/database/plugins/auditPlugin";
import softDeletePlugin from "@coreModule/database/plugins/softDeletePlugin";
import {
    ILifeCyclePluginFields,
    IOwnershipPluginFields,
    ISoftDeletePluginFields
} from "@coreModule/database/types/plugin-fields";
import {applyEdificeIndexes} from "./edifice.indexes";
import {IProject} from "../project/project";
import {COLUMN_TYPE} from "armonia/src/modules/core/database/filter/typeOperators";
import {
    PRICE_VISIBILITY_VALUES,
    type PriceVisibility,
} from "armonia/src/modules/propertyManagement/api/realEstate/private/priceVisibility.constants";
import {addModelData} from "@coreModule/database/collections";
import {edificeViews} from "./edifice.views";
import {MediaSimpleSnippet} from "@coreModule/database/schemas/media/media.snippets";
import {validateSchemaDefAgainstMongoose} from "@coreModule/database/utilities/validateSchemaDefAgainstMongoose";
import {EdificeSchemaDef, EDIFICE_FACILITY_ITEM_MAX, EDIFICE_FACILITY_MAX_ITEMS, EDIFICE_PERMIT_NUMBER_MAX, EDIFICE_POSTAL_CODE_MAX, EDIFICE_SHORT_TEXT_MAX, EDIFICE_STREET_MAX} from "armonia/src/modules/propertyManagement/api/realEstate/private/edifice/edifice.schema-def";
import {EDIFICE_ENERGY_CLASS_VALUES, EdificeEnergyClass} from "armonia/src/modules/propertyManagement/api/realEstate/private/edifice/edifice.constants";
import {CountrySimpleSnippet} from "@coreModule/database/schemas/country/country.snippets";
import {StateSimpleSnippet} from "@coreModule/database/schemas/state/state.snippets";
import {CitySimpleSnippet} from "@coreModule/database/schemas/city/city.snippets";
import {CurrencySimpleSnippet} from "@coreModule/database/schemas/currency/currency.snippets";
import {ConstructorSimpleSnippet} from "../constructor/constructor.snippets";
import {UnitTypeSimpleSnippet} from "../unitType/unitType.snippets";
import {ProjectWithImageSnippet} from "../project/project.snippets";
import lifeCyclePlugin from "@coreModule/database/plugins/lifeCyclePlugin";

export interface IEdifice extends Document, IOwnershipPluginFields, ISoftDeletePluginFields, ILifeCyclePluginFields {
    mainImage: IMedia, // main edifice image, used to hover over and select floors
    imageGallery: IMedia[], // image gallery for the edifice
    videoGallery: IMedia[], // video gallery for the edifice
    mediaFiles?: IMedia[], // generic file attachments (PDFs, documents, etc.)
    marketingBooklet?: IMedia, // single marketing booklet PDF
    name: string,
    address: {
        street: string,
        postalCode: string,
        country: ICountry,
        state?: IState,
        city: ICity,
        latitude: number,
        longitude: number
    },
    distanceFromCityCenter: number, //in meters
    totalArea: number, // in square meters
    greenArea: number,
    numberOfFloors?: number,
    numberOfParkingSpaces?: number,
    numberOfGarages?: number,
    numberOfFloorsAboveGround?: number,
    numberOfFloorsUnderGround?: number,
    commercialFacilities: string[],
    neighborhoodFacilities: string[],
    investmentValue: Decimal128, // sensitive
    investmentCurrency: ICurrency, // sensitive
    pricePerMeterSquared?: number, // sale price per m² of unit area
    verandaPricePerMeterSquared?: number, // sale price per m² of veranda area
    saleCurrency?: ICurrency, // currency used for unit sale pricing
    constructors: IConstructor[], // sensitive (designer, prizes)
    propertyTypes: IUnitType[],
    polygonCoordinates?: {x: number; y: number}[],
    project: IProject,
    constructionStartDate?: string,
    expectedCompletionDate?: string,
    actualCompletionDate?: string,
    buildingPermitNumber?: string,
    energyClass?: EdificeEnergyClass,
    /** Public price visibility for this edifice (incl. its price/m²) and everything below it. */
    priceVisibility?: PriceVisibility,
}

const EdificeSchema = new Schema<IEdifice>(
    {
        mainImage: {
            mediaKind: "image",
            type: SchemaTypes.ObjectId,
            ref: "Media",
            required: true,
            refAllowlist: MediaSimpleSnippet,
            dynamicTableConfiguration: {
                sortable: false,
                cellType: COLUMN_TYPE.AVATAR
        }
        },
        imageGallery: {
            mediaKind: "image",
            type: [{
                type: SchemaTypes.ObjectId,
                ref: "Media"
            }],
            default: [],
            refAllowlist: MediaSimpleSnippet,
            dynamicTableConfiguration: {
                visible: false,
                sortable: false,
                cellType: COLUMN_TYPE.AVATAR,
            }
        },
        videoGallery: {
            mediaKind: "video",
            type: [{
                type: SchemaTypes.ObjectId,
                ref: "Media"
            }],
            default: [],
            refAllowlist: MediaSimpleSnippet,
            dynamicTableConfiguration: {
                visible: false,
                sortable: false,
            }
        },
        mediaFiles: {
            type: [{
                type: SchemaTypes.ObjectId,
                ref: "Media"
            }],
            default: [],
            refAllowlist: MediaSimpleSnippet,
            dynamicTableConfiguration: {
                visible: false,
                sortable: false,
            }
        },
        marketingBooklet: {
            type: SchemaTypes.ObjectId,
            ref: "Media",
            required: false,
            refAllowlist: MediaSimpleSnippet,
            dynamicTableConfiguration: {
                visible: false,
                sortable: false,
            },
        },
        name: {
            type: SchemaTypes.String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: EDIFICE_SHORT_TEXT_MAX,
        },
        address: {
            type: {
                street: {
                    type: SchemaTypes.String,
                    required: true,
                    trim: true,
                    minlength: 1,
                    maxlength: EDIFICE_STREET_MAX,
                    dynamicTableConfiguration: {
                        hideColumn: true
                    }
                },
                postalCode: {
                    type: SchemaTypes.String,
                    required: true,
                    trim: true,
                    minlength: 1,
                    maxlength: EDIFICE_POSTAL_CODE_MAX,
                    dynamicTableConfiguration: {
                        hideColumn: true
                    }
                },
                country: {
                    type: SchemaTypes.ObjectId,
                    ref: "Country",
                    refAllowlist: CountrySimpleSnippet,
                    dynamicTableConfiguration: {
                        hideColumn: true
                    }
                },
                state: {
                    type: SchemaTypes.ObjectId,
                    ref: "State",
                    refAllowlist: StateSimpleSnippet,
                    dynamicTableConfiguration: {
                        hideColumn: true
                    }
                },
                city: {
                    type: SchemaTypes.ObjectId,
                    ref: "City",
                    refAllowlist: CitySimpleSnippet,
                    dynamicTableConfiguration: {
                        hideColumn: true
                    }
                },
                latitude: {
                    type: SchemaTypes.Number,
                    required: true,
                    dynamicTableConfiguration: {
                        hideColumn: true
                    }
                },
                longitude: {
                    type: SchemaTypes.Number,
                    required: true,
                    dynamicTableConfiguration: {
                        hideColumn: true
                    }
                }
            },
            dynamicTableConfiguration: {
                filterable: false,
                sortable: false,
                cellType: COLUMN_TYPE.ADDRESS
            },
            required: true
        },
        distanceFromCityCenter: {
            type: SchemaTypes.Number,
            dynamicTableConfiguration: {visible: false},
        },
        totalArea: {
            type: SchemaTypes.Number
        },
        greenArea: {
            type: SchemaTypes.Number,
            dynamicTableConfiguration: {visible: false},
        },
        numberOfFloors: {
            type: SchemaTypes.Number
        },
        numberOfParkingSpaces: {
            type: SchemaTypes.Number,
            dynamicTableConfiguration: {visible: false},
        },
        numberOfGarages: {
            type: SchemaTypes.Number,
            dynamicTableConfiguration: {visible: false},
        },
        numberOfFloorsAboveGround: {
            type: SchemaTypes.Number,
            dynamicTableConfiguration: {visible: false},
        },
        numberOfFloorsUnderGround: {
            type: SchemaTypes.Number,
            dynamicTableConfiguration: {visible: false},
        },
        commercialFacilities: {
            type: [{
                type: SchemaTypes.String,
                trim: true,
                minlength: 1,
                maxlength: EDIFICE_FACILITY_ITEM_MAX,
            }],
            default: [],
            validate: {
                validator: function(value: string[]) {
                    return !value || value.length <= EDIFICE_FACILITY_MAX_ITEMS;
                },
                message: `Cannot have more than ${EDIFICE_FACILITY_MAX_ITEMS} commercial facilities`,
            },
            dynamicTableConfiguration: {
                visible: false,
                filterable: false,
                sortable: false,
            }
        },
        neighborhoodFacilities: {
            type: [{
                type: SchemaTypes.String,
                trim: true,
                minlength: 1,
                maxlength: EDIFICE_FACILITY_ITEM_MAX,
            }],
            default: [],
            validate: {
                validator: function(value: string[]) {
                    return !value || value.length <= EDIFICE_FACILITY_MAX_ITEMS;
                },
                message: `Cannot have more than ${EDIFICE_FACILITY_MAX_ITEMS} neighborhood facilities`,
            },
            dynamicTableConfiguration: {
                visible: false,
                filterable: false,
                sortable: false,
            }
        },
        investmentValue: {
            type: SchemaTypes.Decimal128,
            required: true,
            set: (v: number | string | Decimal128 | null | undefined) => {
                // Queries run the setter too: `{amount: {$ne: null}}` passes null (TD-B182).
                if (v == null || v instanceof Decimal128) return v;
                return Decimal128.fromString(v.toString());
            },
            validate: {
                validator: function(value: Decimal128) {
                    if (!value) return false;
                    const numValue = parseFloat(value.toString());
                    return numValue >= 0;
                },
                message: 'Investment value must be non-negative'
            },
            dynamicTableConfiguration: {currencyPath: "investmentCurrency"},
        },
        investmentCurrency: {
            type: SchemaTypes.ObjectId,
            ref: 'Currency',
            required: true,
            refAllowlist: CurrencySimpleSnippet,
            dynamicTableConfiguration: {
                visible: false,
                refDisplayKey: ["symbol", "name"],
            },
        },
        pricePerMeterSquared: {
            type: SchemaTypes.Number,
            required: false,
            min: 0,
            dynamicTableConfiguration: {currencyPath: "saleCurrency"},
        },
        verandaPricePerMeterSquared: {
            type: SchemaTypes.Number,
            required: false,
            min: 0,
            dynamicTableConfiguration: {visible: false, currencyPath: "saleCurrency"},
        },
        saleCurrency: {
            type: SchemaTypes.ObjectId,
            ref: 'Currency',
            required: false,
            refAllowlist: CurrencySimpleSnippet,
            dynamicTableConfiguration: {
                visible: false,
                refDisplayKey: ["symbol", "name"],
            },
        },
        constructors: {
            type: [{
                type: SchemaTypes.ObjectId,
                ref: 'Constructor',
                refAllowlist: ConstructorSimpleSnippet,
            }],
            dynamicTableConfiguration: {
                visible: false,
                refDisplayKey: ["name"],
            },
        },
        propertyTypes: {
            type: [SchemaTypes.ObjectId],
            ref: 'UnitType',
            refAllowlist: UnitTypeSimpleSnippet,
            dynamicTableConfiguration: {
                visible: false,
                refDisplayKey: ["name"],
            },
        },
        polygonCoordinates: {
            type: [{
                x: {
                    type: SchemaTypes.Number,
                    required: true,
                    min: 0,
                    max: 1,
                    dynamicTableConfiguration: {
                        filterable: false,
                        sortable: false,
                        hideColumn: true
                    }
                },
                y: {
                    type: SchemaTypes.Number,
                    required: true,
                    min: 0,
                    max: 1,
                    dynamicTableConfiguration: {
                        filterable: false,
                        sortable: false,
                        hideColumn: true
                    }
                }
            }],
            required: false,
            default: undefined,
            validate: {
                validator: function(value: {x: number, y: number}[]) {
                    if (!value || value.length === 0) return true;
                    return value.length >= 3;
                },
                message: 'Polygon coordinates must have at least 3 points'
            },
            dynamicTableConfiguration: {
                hideColumn: true,
                filterable: false,
                sortable: false,
                visible: false,
            }
        },
        project: {
            type: SchemaTypes.ObjectId,
            ref: 'Project',
            required: true,
            refAllowlist: ProjectWithImageSnippet,
            dynamicTableConfiguration: {
                refDisplayKey: ["name"],
                avatarPath: "mainImage",
            },
        },
        constructionStartDate: {
            type: SchemaTypes.String,
            required: false,
            index: true,
            dynamicTableConfiguration: {cellType: COLUMN_TYPE.DATE},
        },
        expectedCompletionDate: {
            type: SchemaTypes.String,
            required: false,
            index: true,
            dynamicTableConfiguration: {cellType: COLUMN_TYPE.DATE},
        },
        actualCompletionDate: {
            type: SchemaTypes.String,
            required: false,
            index: true,
            dynamicTableConfiguration: {visible: false, cellType: COLUMN_TYPE.DATE},
        },
        buildingPermitNumber: {
            type: SchemaTypes.String,
            required: false,
            trim: true,
            maxlength: EDIFICE_PERMIT_NUMBER_MAX,
            dynamicTableConfiguration: {visible: false},
        },
        energyClass: {
            type: SchemaTypes.String,
            enum: [...EDIFICE_ENERGY_CLASS_VALUES],
            required: false,
            index: true,
            dynamicTableConfiguration: { hideColumn: true },
        },
        priceVisibility: {
            type: SchemaTypes.String,
            enum: [...PRICE_VISIBILITY_VALUES],
            required: false,
            default: "inherit",
            dynamicTableConfiguration: {
                filterable: true,
                sortable: true,
                cellType: COLUMN_TYPE.ENUM,
                visible: false,
            },
        },
    },
    {
        accessMode: "loose"
    }
);

ownershipPlugin(EdificeSchema);
publicMediaPlugin(EdificeSchema, {schemaDef: EdificeSchemaDef});
auditPlugin(EdificeSchema);
softDeletePlugin(EdificeSchema);
lifeCyclePlugin(EdificeSchema);
applyEdificeIndexes(EdificeSchema);
EdificeSchema.path('investmentValue').get(function(v: Decimal128) {
    // (fixes TypeScript compatibility)
    return v ? parseFloat(v.toString()) : null;
});

const Edifice = model<IEdifice>('Edifice', EdificeSchema);
normalizeSchemaPermissions(Edifice);
export default Edifice;

addModelData(Edifice, edificeViews);
validateSchemaDefAgainstMongoose(EdificeSchema, EdificeSchemaDef, "Edifice");