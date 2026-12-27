function validNumber(value,minimum=0){
    return (
        typeof value==="number" &&
        Number.isFinite(value) &&
        value>=minimum
    )
        ?value
        :null;
}

function validArray(value,minimum=0){
    if(!Array.isArray(value)){
        return null;
    }

    const numbers=value.map(
        item=>validNumber(item,minimum)
    );

    return numbers.some(item=>item!==null)
        ?numbers
        :null;
}

function validReference(value){
    if(typeof value==="string"&&value.length>0){
        return value;
    }

    return validNumber(value);
}

function removeMissingFields(record){
    return Object.fromEntries(
        Object.entries(record).filter(
            ([,value])=>
                value!==null &&
                value!==undefined
        )
    );
}


// Extract FIT heart rate zone records

function extractZoneRecords(messages){
    const records=messages.timeInZoneMesgs??[];

    if(!Array.isArray(records)){
        return [];
    }

    return records.map(record=>
        removeMissingFields({
            reference_message:validReference(
                record.referenceMesg
            ),

            reference_index:validNumber(
                record.referenceIndex
            ),

            calculation_type:validReference(
                record.hrCalcType
            ),

            max_heart_rate_bpm:validNumber(
                record.maxHeartRate,
                1
            ),

            resting_heart_rate_bpm:validNumber(
                record.restingHeartRate,
                1
            ),

            zone_high_boundaries_bpm:validArray(
                record.hrZoneHighBoundary,
                1
            ),

            time_in_hr_zone_seconds:validArray(
                record.timeInHrZone
            ),
        })
    ).filter(
        record=>Object.keys(record).length>0
    );
}


// Extract Garmin performance metadata

export function extractGarminPerformance(
    activity,
    messages
){
    const metadata={};

    const vo2Max=validNumber(
        activity.vO2MaxValue,
        1
    );

    if(vo2Max!==null){
        metadata.garmin_vo2_max=vo2Max;
    }


    // Preserve Garmin's five-zone activity summary

    const zoneDurations=[
        activity.hrTimeInZone_1,
        activity.hrTimeInZone_2,
        activity.hrTimeInZone_3,
        activity.hrTimeInZone_4,
        activity.hrTimeInZone_5,
    ].map(value=>validNumber(value));

    if(zoneDurations.some(value=>value!==null)){
        metadata.garmin_hr_zone_seconds=zoneDurations;
    }


    // Preserve FIT heart rate zone records separately

    const zoneRecords=extractZoneRecords(messages);

    if(zoneRecords.length>0){
        metadata.fit_hr_zone_records=zoneRecords;
    }


    // Extract recorded resting heart rate

    const profiles=messages.userProfileMesgs??[];

    if(Array.isArray(profiles)){
        const profile=profiles.find(item=>
            validNumber(item.restingHeartRate,1)!==null
        );

        if(profile){
            metadata.fit_resting_heart_rate_bpm=
                profile.restingHeartRate;
        }
    }


    // Extract reported heart rate zone calculation type

    const targets=messages.zonesTargetMesgs??[];

    if(Array.isArray(targets)){
        const target=targets.find(item=>
            validReference(item.hrCalcType)!==null
        );

        if(target){
            metadata.fit_hr_calculation_type=
                target.hrCalcType;
        }
    }

    return metadata;
}


// Merge new performance metadata without removing
// existing activity metadata

export function mergeGarminPerformance(
    existingMetadata,
    performance
){
    const existing=
        existingMetadata &&
        typeof existingMetadata==="object" &&
        !Array.isArray(existingMetadata)
            ?existingMetadata
            :{};

    const previous=
        existing.garmin_performance &&
        typeof existing.garmin_performance==="object" &&
        !Array.isArray(existing.garmin_performance)
            ?existing.garmin_performance
            :{};

    return {
        ...existing,

        garmin_performance:{
            ...previous,
            ...performance,
        },
    };
}